/**
 * Email cleaning: turn a raw email body into short, plain text that is cheap to
 * send to the AI. Pure functions only (unit-tested in Node).
 *
 * Pipeline (see cleanEmailBody):
 *   pick plain vs HTML → HTML to text → strip quoted replies → strip signature
 *   → strip tracking junk → normalise whitespace → truncate
 */

/** Hosts whose links must survive cleaning: the AI extracts them as meeting_link. */
const MEETING_HOST_RE =
  /(^|\.)(meet\.google\.com|zoom\.us|zoom\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|gotomeeting\.com|meet\.jit\.si|chime\.aws|bluejeans\.com)$/i;

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export function hostOf(url: string): string {
  const m = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return m ? m[1].toLowerCase() : '';
}

export function isMeetingUrl(url: string): boolean {
  return MEETING_HOST_RE.test(hostOf(url));
}

// ---------------------------------------------------------------------------
// HTML → text
// ---------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  zwnj: '', zwj: '', shy: '', lrm: '', rlm: '',
  ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', yen: '¥', cent: '¢',
  times: '×', divide: '÷', deg: '°', rarr: '→', larr: '←',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, ent: string) => {
    if (ent[0] === '#') {
      const code = ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    const named = NAMED_ENTITIES[ent.toLowerCase()];
    return named !== undefined ? named : match;
  });
}

/** Removes <blockquote> blocks (quoted replies in HTML mail), innermost first. */
export function removeHtmlBlockquotes(html: string): string {
  const innermost = /<blockquote\b[^>]*>(?:(?!<blockquote\b)[\s\S])*?<\/blockquote\s*>/gi;
  let prev: string;
  let out = html;
  do {
    prev = out;
    out = out.replace(innermost, '');
  } while (out !== prev);
  return out;
}

export function htmlToText(html: string): string {
  let s = html;
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<(head|style|script|title|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, '');
  // Links: keep the URL only for meeting links, otherwise keep just the visible text.
  s = s.replace(/<a\b[^>]*?\bhref\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a\s*>/gi, (_m, rawHref: string, inner: string) => {
    const href = decodeEntities(rawHref).trim();
    return isMeetingUrl(href) && !inner.includes(href) ? `${inner} ${href} ` : inner;
  });
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<li\b[^>]*>/gi, '\n- ');
  // (</li> is not here: each <li> already starts a new line, so list items stay compact.)
  s = s.replace(/<\/?(p|div|tr|h[1-6]|table|tbody|thead|ul|ol|blockquote|section|article|header|footer|hr)\b[^>]*>/gi, '\n');
  s = s.replace(/<\/t[dh]\s*>/gi, ' ');
  s = s.replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  return normalizeWhitespace(s);
}

// ---------------------------------------------------------------------------
// Quoted replies, forwards, signatures
// ---------------------------------------------------------------------------

/** Forwarded mail: the quoted part IS the content, so we must not cut it. */
export function isForwardEmail(subject: string, body: string): boolean {
  return (
    /^\s*(fwd?|fw)\s*:/i.test(subject) ||
    /-{3,}\s*Forwarded message\s*-{3,}|Begin forwarded message:/i.test(body)
  );
}

/** Removes leading "> " markers but keeps the text (used for forwards). */
export function unquoteLines(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/^(\s*>)+ ?/, ''))
    .join('\n');
}

/** Index of the line where the quoted previous message begins, or -1. */
function findReplyCut(lines: string[]): number {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^-{2,}\s*Original Message\s*-{2,}/i.test(line)) return i;

    // Gmail / Apple: "On Mon, 8 Dec 2026 at 10:00, Asha <a@b.com> wrote:" (often wrapped over 2 lines)
    if (/^On\s/.test(line)) {
      const joined = i + 1 < lines.length ? `${line} ${lines[i + 1].trim()}` : line;
      if (/^On\s.{5,250}\bwrote:\s*$/.test(line) || /^On\s.{5,250}\bwrote:\s*$/.test(joined)) return i;
    }

    // Outlook: "From: …" followed within a few lines by "Sent:/Date:" and "To:/Subject:"
    if (/^\*?From:\*?\s/.test(line)) {
      const window = lines.slice(i + 1, i + 6).map((l) => l.trim());
      const hasSent = window.some((l) => /^\*?(Sent|Date):\*?\s/.test(l));
      const hasTo = window.some((l) => /^\*?(To|Subject):\*?\s/.test(l));
      if (hasSent && hasTo) {
        return i > 0 && /^_{8,}$/.test(lines[i - 1].trim()) ? i - 1 : i;
      }
    }
  }
  return -1;
}

/** Drops the quoted earlier conversation from a reply. */
export function stripQuotedReplies(text: string): string {
  let lines = text.split('\n');
  const cut = findReplyCut(lines);
  // cut === 0 means the email is nothing but a quote: keep it rather than return nothing.
  if (cut > 0) lines = lines.slice(0, cut);
  const unquoted = lines.filter((l) => !/^\s*>/.test(l));
  // If everything was quoted, fall back to the unquoted text.
  return unquoted.some((l) => l.trim()) ? unquoted.join('\n') : unquoteLines(lines.join('\n'));
}

const SIG_DELIMITER_RE = /^--\s?$/;
const MOBILE_FOOTER_RE =
  /^(sent from my (iphone|ipad|android|samsung|galaxy|mobile|phone|oneplus|xiaomi|pixel)|sent from (outlook|mail for windows|yahoo mail)|get outlook for (ios|android))\b/i;
const SIGN_OFF_RE =
  /^((best|kind|warm|warmest|with)\s+regards|regards|(many\s+)?thanks(\s*(and|&)\s*regards)?|thank you|cheers|sincerely|yours\s+(truly|sincerely|faithfully)|best wishes|best)[,.!]?$/i;

/** Removes the sender's signature block and mobile footers. */
export function stripSignature(text: string): string {
  const lines = text.split('\n');
  let cut = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (SIG_DELIMITER_RE.test(t) || MOBILE_FOOTER_RE.test(t)) {
      cut = i;
      break;
    }
  }

  // A sign-off ("Regards,") near the end: drop it and the short tail (name, title, phone).
  for (let i = cut - 1; i >= 2; i--) {
    if (!SIGN_OFF_RE.test(lines[i].trim())) continue;
    const tail = lines.slice(i + 1, cut);
    const tailText = tail.join('\n');
    const tailIsShort = tail.filter((l) => l.trim()).length <= 8 && tailText.length <= 400;
    const tailHasMeeting = (tailText.match(URL_RE) || []).some(isMeetingUrl);
    if (tailIsShort && !tailHasMeeting) cut = i;
    break;
  }
  return lines.slice(0, cut).join('\n');
}

// ---------------------------------------------------------------------------
// Tracking junk & whitespace
// ---------------------------------------------------------------------------

const INVISIBLE_RE = /[\u200B-\u200F\u2028\u2029\u2060-\u2064\uFEFF\u034F\u00AD\u180E]/g;
const BOILERPLATE_LINE_RE =
  /\b(unsubscribe|view (this|it|the) (email |message )?(online|in (your|a) browser)|manage (your )?(email |subscription )?preferences|email preferences|update your preferences)\b/i;

export function stripTrackingJunk(text: string, maxUrlLength = 60): string {
  let s = text.replace(INVISIBLE_RE, '');
  s = s.replace(/\[(image|cid):[^\]]*\]/gi, '');
  s = s.replace(URL_RE, (url) => {
    if (isMeetingUrl(url) || url.length <= maxUrlLength) return url;
    const host = hostOf(url);
    return host ? `[link: ${host}]` : '';
  });
  // Short boilerplate lines only; a long line that happens to mention "unsubscribe" is kept.
  s = s
    .split('\n')
    .filter((l) => !(l.length < 160 && BOILERPLATE_LINE_RE.test(l)))
    .join('\n');
  return s;
}

export function normalizeWhitespace(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00A0\t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const TRUNCATION_MARK = ' …[truncated]';

/** Cuts text to at most `max` characters (including the marker), on a word boundary if possible. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const room = Math.max(0, max - TRUNCATION_MARK.length);
  let cut = text.slice(0, room);
  const lastSpace = cut.search(/\s\S*$/);
  if (lastSpace > room * 0.8) cut = cut.slice(0, lastSpace);
  return cut.trimEnd() + TRUNCATION_MARK;
}

// ---------------------------------------------------------------------------
// Full pipeline
// ---------------------------------------------------------------------------

const USELESS_PLAIN_RE =
  /(does ?n[o']t|cannot|can't) (support|display) html|view (this|it) (email |message )?(online|in (a|your) browser)/i;

/** Prefer the text/plain part unless it is missing or a "please view in HTML" stub. */
function plainIsUsable(plain: string): boolean {
  const t = plain.trim();
  if (t.length < 40) return false;
  return !(t.length < 400 && USELESS_PLAIN_RE.test(t));
}

export interface CleanInput {
  plain: string;
  html: string;
  subject: string;
}

export const READER_MENTIONS_HEADER = '[Lines further down that mention the reader:]';

/**
 * When a long email (e.g. a 300-name shortlist) is truncated, the reader's own
 * line may be cut off. This appends up to `maxExtra` chars of the lines from
 * the cut-off part that mention one of `names` (case-insensitive).
 */
export function appendReaderMentions(full: string, truncated: string, names: string[], maxExtra = 400): string {
  const needles = names.map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 3);
  if (!needles.length || truncated.length >= full.length) return truncated;
  const cutAt = truncated.endsWith(TRUNCATION_MARK) ? truncated.length - TRUNCATION_MARK.length : truncated.length;
  const hits = full
    .slice(cutAt)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && needles.some((n) => l.toLowerCase().includes(n)));
  if (!hits.length) return truncated;
  let extra = '';
  for (const line of hits) {
    const piece = line.slice(0, 200);
    if (extra.length + piece.length + 1 > maxExtra) break;
    extra += `\n${piece}`;
  }
  return extra ? `${truncated}\n${READER_MENTIONS_HEADER}${extra}` : truncated;
}

export interface CleanOptions {
  maxChars?: number;
  maxUrlLength?: number;
  /** Your names / roll number: their lines survive truncation (see appendReaderMentions). */
  readerNames?: string[];
}

export function cleanEmailBody(input: CleanInput, opts: CleanOptions = {}): string {
  const { maxChars = 2000, maxUrlLength = 60, readerNames = [] } = opts;
  const forward = isForwardEmail(input.subject, input.plain || input.html);

  let text = plainIsUsable(input.plain)
    ? input.plain
    : htmlToText(forward ? input.html : removeHtmlBlockquotes(input.html));

  text = normalizeWhitespace(text);
  text = forward ? unquoteLines(text) : stripQuotedReplies(text);
  text = stripSignature(text);
  text = stripTrackingJunk(text, maxUrlLength);
  text = normalizeWhitespace(text);
  return appendReaderMentions(text, truncate(text, maxChars), readerNames);
}
