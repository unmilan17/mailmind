/**
 * Date/time formatting. Everything is shown in India time (IST), whatever the
 * phone's own time zone, because MailMind reasons in IST.
 */
const TZ = 'Asia/Kolkata';
const DAY_MS = 86_400_000;

const parts = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...opts }).formatToParts(d);
const part = (p: Intl.DateTimeFormatPart[], type: string) => p.find((x) => x.type === type)?.value ?? '';

/** "YYYY-MM-DD" of the IST calendar day containing `d`. */
export function istDateKey(d: Date | string | number): string {
  const p = parts(new Date(d), { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${part(p, 'year')}-${part(p, 'month')}-${part(p, 'day')}`;
}

/** Whole days from today (IST) to the given "YYYY-MM-DD". */
export function daysFromToday(dateKey: string, now: number): number {
  const a = Date.parse(`${istDateKey(now)}T00:00:00Z`);
  const b = Date.parse(`${dateKey}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

/** "11:00" (24-hour, IST). */
export function fmtTime(iso: string): string {
  const p = parts(new Date(iso), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${part(p, 'hour')}:${part(p, 'minute')}`;
}

/** "Wed 16 Dec" for a "YYYY-MM-DD" (interpreted as an IST day). */
export function fmtDateKey(dateKey: string, withYear = false): string {
  const d = new Date(`${dateKey}T12:00:00+05:30`);
  const p = parts(d, { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
  return `${part(p, 'weekday')} ${part(p, 'day')} ${part(p, 'month')}${withYear ? ` ${part(p, 'year')}` : ''}`;
}

/** "Today", "Tomorrow", "Yesterday", or "Wed 16 Dec". */
export function fmtDayName(dateKey: string, now: number): string {
  const diff = daysFromToday(dateKey, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return fmtDateKey(dateKey, Math.abs(diff) > 300);
}

/** "Monday 14 December" (page headers). */
export function fmtLongDate(now: number): string {
  const p = parts(new Date(now), { weekday: 'long', day: 'numeric', month: 'long' });
  return `${part(p, 'weekday')} ${part(p, 'day')} ${part(p, 'month')}`;
}

export interface WhenInput {
  startIso: string;
  endIso: string;
  allDay: boolean;
}

/** Day of an event start (all-day values are already "YYYY-MM-DD"). */
export function eventDateKey(ev: WhenInput): string {
  return ev.allDay ? ev.startIso.slice(0, 10) : istDateKey(ev.startIso);
}

/** Time part of an event: "11:00–12:00", "All day", or "All day, until Tue 22 Dec". */
export function fmtEventTime(ev: WhenInput): string {
  if (ev.allDay) {
    const end = ev.endIso.slice(0, 10);
    return end && end !== ev.startIso.slice(0, 10) ? `All day, until ${fmtDateKey(end)}` : 'All day';
  }
  const start = fmtTime(ev.startIso);
  if (!ev.endIso) return start;
  const sameDay = istDateKey(ev.startIso) === istDateKey(ev.endIso);
  return sameDay ? `${start}–${fmtTime(ev.endIso)}` : `${start} to ${fmtDateKey(istDateKey(ev.endIso))} ${fmtTime(ev.endIso)}`;
}

/** Full "when": "Tomorrow, 11:00–12:00" or "Sun 20 Dec, all day". */
export function fmtEventWhen(ev: WhenInput, now: number): string {
  const t = fmtEventTime(ev);
  return `${fmtDayName(eventDateKey(ev), now)}, ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

/** True if the event has finished. */
export function isOver(ev: WhenInput, now: number): boolean {
  if (ev.allDay) return daysFromToday((ev.endIso || ev.startIso).slice(0, 10), now) < 0;
  return Date.parse(ev.endIso || ev.startIso) < now;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "12 Dec". */
export function fmtAgo(iso: string | number, now: number): string {
  const t = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const days = daysFromToday(istDateKey(t), now);
  if (days === 0) return `${Math.floor(s / 3600)} h ago`;
  if (days === -1) return 'yesterday';
  return fmtDateKey(istDateKey(t), days < -300).replace(/^\w+ /, '');
}

/** Short received-time for a mail row: "14:05" today, else "Sun 13 Dec". */
export function fmtReceived(iso: string, now: number): string {
  return daysFromToday(istDateKey(iso), now) === 0 ? fmtTime(iso) : fmtDateKey(istDateKey(iso)).replace(/^\w+ /, '');
}

/** 1440 → "1 day", 60 → "1 hour", 90 → "90 min". */
export function fmtMinutes(m: number): string {
  if (m === 0) return 'at start';
  if (m % 1440 === 0) return `${m / 1440} day${m === 1440 ? '' : 's'}`;
  if (m % 60 === 0) return `${m / 60} hour${m === 60 ? '' : 's'}`;
  return `${m} min`;
}

/** Very short day for compact rows: "Today", "Tue", or "21 Dec" a week or more ahead. */
export function fmtShortDay(dateKey: string, now: number): string {
  const d = daysFromToday(dateKey, now);
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (d === 0) return 'Today';
  if (d > 0 && d < 7) return new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(date);
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
}

/** The backend stops counting unread mail at 100, so 100 means "100 or more". */
export const UNREAD_CAP = 100;
export function fmtUnread(n: number): string {
  return n >= UNREAD_CAP ? `${UNREAD_CAP}+` : String(n);
}
