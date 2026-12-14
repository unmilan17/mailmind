/**
 * Walking a Gmail API message payload (MIME tree) to find the text bodies.
 * Decoding bytes needs Apps Script's Utilities, so the decoder is injected:
 * this file stays pure and unit-testable.
 */

export interface MimeHeader {
  name?: string;
  value?: string;
}

export interface MimePart {
  mimeType?: string;
  filename?: string;
  headers?: MimeHeader[];
  body?: { data?: unknown; size?: number; attachmentId?: string };
  parts?: MimePart[];
}

/** Turns a part's body.data into a string using the given charset. */
export type BodyDecoder = (data: unknown, charset: string) => string;

export function getHeader(headers: MimeHeader[] | undefined, name: string): string {
  const lower = name.toLowerCase();
  const h = (headers || []).find((x) => (x.name || '').toLowerCase() === lower);
  return h && h.value ? h.value : '';
}

/** All values of a header that can appear several times (e.g. Delivered-To). */
export function getHeaderValues(headers: MimeHeader[] | undefined, name: string): string[] {
  const lower = name.toLowerCase();
  return (headers || []).filter((x) => (x.name || '').toLowerCase() === lower && x.value).map((x) => x.value as string);
}

/** Charset from the part's Content-Type header (default UTF-8). */
export function charsetOf(part: MimePart): string {
  const ct = getHeader(part.headers, 'Content-Type');
  const m = /charset\s*=\s*"?([^";\s]+)"?/i.exec(ct);
  return m ? m[1] : 'UTF-8';
}

export interface ExtractedBodies {
  plain: string;
  html: string;
  hasCalendarInvite: boolean;
}

/**
 * Depth-first walk. Collects inline text/plain and text/html parts (attachments
 * are ignored) and notes whether a calendar invite is attached.
 */
export function extractBodies(payload: MimePart | undefined, decode: BodyDecoder): ExtractedBodies {
  const plain: string[] = [];
  const html: string[] = [];
  let hasCalendarInvite = false;

  const visit = (part: MimePart) => {
    const type = (part.mimeType || '').toLowerCase();
    if (type === 'text/calendar' || type === 'application/ics' || /\.ics$/i.test(part.filename || '')) {
      hasCalendarInvite = true;
    }
    if (part.parts && part.parts.length) {
      part.parts.forEach(visit);
      return;
    }
    const isAttachment = !!part.filename || !!(part.body && part.body.attachmentId);
    const data = part.body && part.body.data;
    if (isAttachment || !data) return;
    if (type === 'text/plain') plain.push(decode(data, charsetOf(part)));
    else if (type === 'text/html') html.push(decode(data, charsetOf(part)));
  };

  if (payload) visit(payload);
  return { plain: plain.join('\n\n'), html: html.join('\n'), hasCalendarInvite };
}
