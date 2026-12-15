/**
 * Gmail access through the Gmail *advanced service* (Gmail API v1).
 *
 * Why not GmailApp? GmailApp can only label whole threads. If a new reply arrives
 * in a thread we already processed, a thread label would hide it from the next
 * scan. The Gmail API labels individual messages, needs only the narrower
 * gmail.modify scope, and gives us headers + category labels directly.
 */
import { CONFIG } from '../config';
import { parseAddress } from '../core/filters';
import { gmailThreadLink } from '../core/links';
import { extractBodies, getHeader, getHeaderValues, type MimePart } from '../core/mime';
import type { EmailMessage } from '../core/types';
import { PROP, getProp, setProp } from './props';

const USER = 'me';

function api(): GoogleAppsScript.Gmail {
  if (typeof Gmail === 'undefined' || !Gmail || !Gmail.Users) {
    throw new Error('Gmail advanced service is not enabled. Re-push appsscript.json (npm run push).');
  }
  return Gmail;
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

const labelIdCache: Record<string, string> = {};

/** Returns the label's id, creating the label if it doesn't exist. */
export function ensureLabel(name: string): string {
  if (labelIdCache[name]) return labelIdCache[name];
  const labels = api().Users!.Labels!.list(USER).labels || [];
  let label = labels.find((l) => l.name === name);
  if (!label) {
    label = api().Users!.Labels!.create(
      { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' },
      USER,
    );
  }
  labelIdCache[name] = label.id!;
  return label.id!;
}

/** Creates the MailMind label tree and returns the "processed" label id. */
export function ensureMailMindLabels(): string {
  ensureLabel(CONFIG.labels.root);
  return ensureLabel(CONFIG.labels.processed);
}

/** Adds/removes a label on many messages (Gmail allows 1000 ids per call). */
export function modifyLabel(messageIds: string[], labelId: string, action: 'add' | 'remove'): void {
  for (let i = 0; i < messageIds.length; i += 1000) {
    const ids = messageIds.slice(i, i + 1000);
    const req = action === 'add' ? { ids, addLabelIds: [labelId] } : { ids, removeLabelIds: [labelId] };
    api().Users!.Messages!.batchModify(req, USER);
  }
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export interface ListOptions {
  query?: string;
  labelIds?: string[];
  max: number;
}

/** Message ids matching a search, newest first. */
export function listMessageIds(opts: ListOptions): string[] {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const args: Record<string, unknown> = { maxResults: Math.min(500, opts.max - ids.length) };
    if (opts.query) args.q = opts.query;
    if (opts.labelIds) args.labelIds = opts.labelIds;
    if (pageToken) args.pageToken = pageToken;
    const res = api().Users!.Messages!.list(USER, args);
    (res.messages || []).forEach((m) => m.id && ids.push(m.id));
    pageToken = res.nextPageToken || undefined;
  } while (pageToken && ids.length < opts.max);
  return ids.slice(0, opts.max);
}

/**
 * Body data from the advanced service may arrive as a base64url string or as a
 * byte array depending on the runtime, so handle both.
 */
function decodeBody(data: unknown, charset: string): string {
  let bytes: GoogleAppsScript.Byte[];
  if (typeof data === 'string') {
    const padded = data + '='.repeat((4 - (data.length % 4)) % 4);
    bytes = Utilities.base64DecodeWebSafe(padded);
  } else if (Array.isArray(data)) {
    bytes = data as GoogleAppsScript.Byte[];
  } else {
    return '';
  }
  try {
    return Utilities.newBlob(bytes).getDataAsString(charset);
  } catch {
    return Utilities.newBlob(bytes).getDataAsString('UTF-8');
  }
}

export function getMessage(id: string): EmailMessage {
  const msg = api().Users!.Messages!.get(USER, id, { format: 'full' });
  const payload = msg.payload as MimePart | undefined;
  const headers = payload && payload.headers;
  const from = getHeader(headers, 'From');
  const addr = parseAddress(from);
  const bodies = extractBodies(payload, decodeBody);
  const html = bodies.html.length > CONFIG.gmail.maxHtmlChars ? bodies.html.slice(0, CONFIG.gmail.maxHtmlChars) : bodies.html;

  return {
    id: msg.id || id,
    threadId: msg.threadId || '',
    receivedAtMs: Number(msg.internalDate) || Date.now(),
    from,
    fromName: addr.name,
    fromEmail: addr.email,
    subject: getHeader(headers, 'Subject'),
    snippet: msg.snippet || '',
    labelIds: msg.labelIds || [],
    headers: {
      listUnsubscribe: getHeader(headers, 'List-Unsubscribe'),
      listId: getHeader(headers, 'List-Id'),
      precedence: getHeader(headers, 'Precedence'),
      messageId: getHeader(headers, 'Message-ID'),
      deliveredTo: getHeaderValues(headers, 'Delivered-To'),
      xForwardedFor: getHeader(headers, 'X-Forwarded-For'),
    },
    plain: bodies.plain,
    html,
    hasCalendarInvite: bodies.hasCalendarInvite,
  };
}

/** Address of the mailbox this script reads (cached in Script Properties). */
export function getAccountEmail(): string {
  const cached = getProp(PROP.ACCOUNT_EMAIL);
  if (cached) return cached;
  const email = (api().Users!.getProfile(USER).emailAddress || '').toLowerCase();
  if (email) setProp(PROP.ACCOUNT_EMAIL, email);
  return email;
}

/** Link that opens the email's conversation in Gmail on the web, in this account. */
export function gmailLink(threadId: string): string {
  return gmailThreadLink(threadId, getAccountEmail());
}

/** Unread important inbox mail (capped at 100; clients show 100 as "100+"). */
export function countUnreadImportant(): number {
  return listMessageIds({ query: 'in:inbox is:unread is:important', max: 100 }).length;
}
