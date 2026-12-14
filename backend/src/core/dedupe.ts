/**
 * Duplicate-event detection. Pure: unit-tested in Node.
 *
 * Two layers:
 *  1. Same Gmail message already produced an event at the same start time.
 *  2. Any MailMind event at the same start time with a similar title
 *     (e.g. a reminder email about the same interview).
 */

export interface EventKey {
  title: string;
  allDay: boolean;
  /** Timed: start instant. */
  startMs: number;
  /** All-day: "YYYY-MM-DD". */
  startDate: string;
  /** Gmail message id the event came from ('' if unknown). */
  messageId: string;
}

const PREFIX_RE = /^(re|fwd?|fw|reminder|invitation|updated invitation|invite|accepted|confirmed?)\s*:\s*/i;

/** Lower-case, no punctuation, no "Re:/Reminder:" prefixes, single spaces. */
export function normalizeTitle(title: string): string {
  let t = title.trim();
  let prev: string;
  do {
    prev = t;
    t = t.replace(PREFIX_RE, '');
  } while (t !== prev);
  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set(['the', 'a', 'an', 'for', 'with', 'of', 'on', 'at', 'to', 'and', 'in', 'your', 'my']);

/** True if two titles very likely describe the same thing. */
export function titlesSimilar(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const [short, long] = na.length <= nb.length ? [na, nb] : [nb, na];
  if (short.length >= 6 && long.includes(short)) return true;

  const words = (s: string) => new Set(s.split(' ').filter((w) => w && !STOP_WORDS.has(w)));
  const wa = words(na);
  const wb = words(nb);
  if (!wa.size || !wb.size) return false;
  let common = 0;
  wa.forEach((w) => wb.has(w) && common++);
  const union = wa.size + wb.size - common;
  return common / union >= 0.6;
}

function sameStart(a: EventKey, b: EventKey, windowMinutes: number): boolean {
  if (a.allDay !== b.allDay) return false;
  if (a.allDay) return a.startDate === b.startDate;
  return Math.abs(a.startMs - b.startMs) <= windowMinutes * 60 * 1000;
}

/** Returns the existing event that `candidate` duplicates, or null. */
export function findDuplicate(candidate: EventKey, existing: EventKey[], windowMinutes = 1): EventKey | null {
  for (const e of existing) {
    if (!sameStart(candidate, e, windowMinutes)) continue;
    if (candidate.messageId && e.messageId === candidate.messageId) return e;
    if (titlesSimilar(candidate.title, e.title)) return e;
  }
  return null;
}
