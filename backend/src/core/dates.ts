/**
 * Date helpers for India Standard Time. Pure: unit-tested in Node.
 *
 * Asia/Kolkata has a fixed offset (UTC+05:30, no daylight saving), so we can do
 * the arithmetic directly instead of relying on a timezone library.
 */

export const IST_OFFSET = '+05:30';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Calendar parts of an instant, as seen in IST. */
function istParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    hh: d.getUTCHours(),
    mm: d.getUTCMinutes(),
    weekday: WEEKDAYS[d.getUTCDay()],
  };
}

/** "2026-12-09" (IST calendar date of the instant). */
export function istDate(ms: number): string {
  const p = istParts(ms);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** "Wednesday 2026-12-09 14:30 IST". */
export function istLabel(ms: number): string {
  const p = istParts(ms);
  return `${p.weekday} ${istDate(ms)} ${pad(p.hh)}:${pad(p.mm)} IST`;
}

/** "2026-12-09T14:30:00+05:30". */
export function istIso(ms: number): string {
  const p = istParts(ms);
  return `${istDate(ms)}T${pad(p.hh)}:${pad(p.mm)}:00${IST_OFFSET}`;
}

/** Adds whole days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Instant at which an IST calendar date starts (00:00 IST). */
export function istDayStartMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
}

export type ParsedDate =
  | { kind: 'date'; date: string } // all-day, "YYYY-MM-DD"
  | { kind: 'datetime'; ms: number };

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

function validDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * Parses what the AI returns: "2026-12-16", "2026-12-16T11:00:00+05:30",
 * "2026-12-16T05:30:00Z" or "2026-12-16T11:00" (no offset → IST).
 * Returns null for anything else, including impossible dates like 2026-02-30.
 */
export function parseIsoDate(input: string): ParsedDate | null {
  const s = (input || '').trim();
  const dm = DATE_RE.exec(s);
  if (dm) {
    const [y, m, d] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
    return validDate(y, m, d) ? { kind: 'date', date: s } : null;
  }
  const m = DATETIME_RE.exec(s);
  if (!m) return null;
  const [y, mo, d, hh, mi, ss] = [1, 2, 3, 4, 5, 6].map((i) => Number(m[i] || 0));
  if (!validDate(y, mo, d) || hh > 23 || mi > 59 || ss > 59) return null;

  let offsetMs = IST_OFFSET_MS;
  const off = m[7];
  if (off) {
    if (off.toUpperCase() === 'Z') offsetMs = 0;
    else {
      const sign = off[0] === '-' ? -1 : 1;
      const digits = off.slice(1).replace(':', '');
      const oh = Number(digits.slice(0, 2));
      const om = Number(digits.slice(2, 4));
      if (oh > 14 || om > 59) return null;
      offsetMs = sign * (oh * 60 + om) * 60 * 1000;
    }
  }
  return { kind: 'datetime', ms: Date.UTC(y, mo - 1, d, hh, mi, ss) - offsetMs };
}

/** Human-readable time of an event: "Tue 2026-12-16 11:00–12:00 IST" or "2026-12-20 (all day)". */
export function describeWhen(ev: {
  allDay: boolean;
  startMs: number;
  endMs: number;
  startDate: string;
  endDateExclusive: string;
}): string {
  if (ev.allDay) {
    const last = addDays(ev.endDateExclusive, -1);
    return last === ev.startDate ? `${ev.startDate} (all day)` : `${ev.startDate} → ${last} (all day)`;
  }
  const start = istLabel(ev.startMs).replace(' IST', '');
  const short = start.replace(/^(\w{3})\w*/, '$1');
  const end = istParts(ev.endMs);
  const sameDay = istDate(ev.startMs) === istDate(ev.endMs);
  const endText = sameDay ? `${pad(end.hh)}:${pad(end.mm)}` : istLabel(ev.endMs).replace(' IST', '');
  return `${short}–${endText} IST`;
}

/**
 * A small lookup table of the 14 days after the email was sent, with weekday
 * names. Language models are unreliable at weekday arithmetic; giving them the
 * table makes "next Tuesday" / "this Friday" resolve correctly.
 */
export function buildDateHints(sentMs: number, days = 14): string {
  const start = istDate(sentMs);
  const parts: string[] = [];
  for (let i = 1; i <= days; i++) {
    const date = addDays(start, i);
    const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()].slice(0, 3);
    parts.push(`${weekday} ${date}`);
  }
  return parts.join(', ');
}
