/**
 * Typed client for the MailMind Web App API, shared by the PWA and the
 * desktop widget. Uses only `fetch`, so it runs in browsers, Tauri and Node 18+.
 */
import type { ApiAction, ApiErrorCode, ApiResponse, ApiResults, WidgetDto } from './index';

export interface Connection {
  /** The Web App "…/exec" URL. */
  url: string;
  /** The secret API token (MM_API_TOKEN). */
  token: string;
}

export type ActionName = ApiAction['action'];
export type ActionArgs<A extends ActionName> = Omit<Extract<ApiAction, { action: A }>, 'action'>;

/** `network`: no connection / timeout. `bad_response`: not MailMind JSON (wrong URL?). */
export type ClientErrorCode = ApiErrorCode | 'network' | 'bad_response';

export class ApiError extends Error {
  readonly code: ClientErrorCode;
  constructor(message: string, code: ClientErrorCode) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

/** Apps Script Web App URLs: consumer and Workspace forms, ending in /exec. */
const WEB_APP_URL_RE = /^https:\/\/script\.google\.com\/(a\/macros\/[^/\s]+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;

export function isValidWebAppUrl(url: string): boolean {
  return WEB_APP_URL_RE.test(url.trim());
}

/** Tokens are 64 hex characters (see backend gas/auth.ts); accept anything long and plain. */
export function isPlausibleToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,256}$/.test(token.trim());
}

export interface CallOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/** Calls one API action and returns its data, or throws ApiError. */
export async function callApi<A extends ActionName>(
  conn: Connection,
  action: A,
  args: ActionArgs<A> = {} as ActionArgs<A>,
  opts: CallOptions = {},
): Promise<ApiResults[A]> {
  // Very rarely Google turns the POST into a plain page visit and the answer is
  // doGet's "API is running" note instead of data. Ask once more; never pass it on.
  const first = await callOnce(conn, action, args, opts);
  if (!isPageVisitAnswer(first)) return first as ApiResults[A];
  const second = await callOnce(conn, action, args, opts);
  if (!isPageVisitAnswer(second)) return second as ApiResults[A];
  throw new ApiError('MailMind gave an unexpected answer. Try again in a moment.', 'bad_response');
}

/** doGet's answer (what /exec says to a browser visit). A POST should never get it. */
export function isPageVisitAnswer(data: unknown): boolean {
  const o = data as { app?: unknown; message?: unknown } | null;
  return !!o && typeof o === 'object' && o.app === 'MailMind' && typeof o.message === 'string';
}

/** The `widget` answer has the lists the widgets draw from. */
export function isWidgetData(data: unknown): data is WidgetDto {
  const o = data as Partial<WidgetDto> | null;
  return !!o && typeof o === 'object' && Array.isArray(o.next) && Array.isArray(o.needsAction) && typeof o.unreadImportant === 'number';
}

async function callOnce<A extends ActionName>(conn: Connection, action: A, args: ActionArgs<A>, opts: CallOptions): Promise<unknown> {
  const doFetch = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 60_000);
  opts.signal?.addEventListener('abort', () => ctrl.abort());

  let text: string;
  try {
    const res = await doFetch(conn.url.trim(), {
      method: 'POST',
      // text/plain = no CORS preflight (Apps Script can't answer one).
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...args, action, token: conn.token.trim() }),
      redirect: 'follow',
      signal: ctrl.signal,
      // Never let a browser or proxy cache private data.
      cache: 'no-store',
      credentials: 'omit',
    });
    text = await res.text();
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(aborted ? 'MailMind took too long to answer.' : 'Can’t reach MailMind. Check your internet connection.', 'network');
  } finally {
    clearTimeout(timer);
  }

  let body: ApiResponse<unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError('That address didn’t answer like MailMind. Check the Web App URL ends in /exec and access is “Anyone”.', 'bad_response');
  }
  if (!body || typeof body !== 'object' || typeof body.ok !== 'boolean') {
    throw new ApiError('Unexpected answer from MailMind.', 'bad_response');
  }
  if (!body.ok) throw new ApiError(body.error || 'Request failed.', body.code || 'server_error');
  return body.data;
}

// ------------------------------------------------------------- setup links
// A setup link carries the connection in the URL *fragment* (#connect=…),
// which browsers never send to any server, so GitHub Pages never sees it.

const PREFIX = 'connect=';

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeSetupFragment(conn: Connection): string {
  return PREFIX + b64urlEncode(JSON.stringify({ u: conn.url.trim(), t: conn.token.trim() }));
}

/** Reads "#connect=…" (with or without the #). Returns null if absent or invalid. */
export function decodeSetupFragment(hash: string): Connection | null {
  const h = hash.replace(/^#/, '');
  if (!h.startsWith(PREFIX)) return null;
  try {
    const o = JSON.parse(b64urlDecode(h.slice(PREFIX.length))) as { u?: unknown; t?: unknown };
    if (typeof o.u !== 'string' || typeof o.t !== 'string') return null;
    if (!isValidWebAppUrl(o.u) || !isPlausibleToken(o.t)) return null;
    return { url: o.u, token: o.t };
  } catch {
    return null;
  }
}
