import { describe, expect, it } from 'vitest';
import { fmtAgo, fmtDayName, fmtShortDay, fmtEventTime, fmtEventWhen, fmtLongDate, fmtMinutes, fmtReceived, istDateKey, isOver, fmtUnread } from '../src/lib/format';

// Mon 14 Dec 2026, 23:50 IST (18:20 UTC): late evening, where UTC and IST dates differ the next morning.
const NOW = Date.parse('2026-12-14T23:50:00+05:30');

describe('IST formatting', () => {
  it('uses the IST date, not the UTC one', () => {
    expect(istDateKey('2026-12-14T20:00:00Z')).toBe('2026-12-15'); // 01:30 IST next day
    expect(fmtLongDate(NOW)).toBe('Monday 14 December');
  });
  it('names nearby days', () => {
    expect(fmtDayName('2026-12-14', NOW)).toBe('Today');
    expect(fmtDayName('2026-12-15', NOW)).toBe('Tomorrow');
    expect(fmtDayName('2026-12-13', NOW)).toBe('Yesterday');
    expect(fmtDayName('2026-12-16', NOW)).toBe('Wed 16 Dec');
  });
  it('formats timed and all-day events', () => {
    const timed = { startIso: '2026-12-16T11:00:00+05:30', endIso: '2026-12-16T12:00:00+05:30', allDay: false };
    expect(fmtEventTime(timed)).toBe('11:00–12:00');
    expect(fmtEventWhen(timed, NOW)).toBe('Wed 16 Dec, 11:00–12:00');
    const bill = { startIso: '2026-12-20', endIso: '2026-12-20', allDay: true };
    expect(fmtEventWhen(bill, NOW)).toBe('Sun 20 Dec, all day');
    expect(fmtEventTime({ startIso: '2026-12-20', endIso: '2026-12-22', allDay: true })).toBe('All day, until Tue 22 Dec');
  });
  it('knows when an event is over', () => {
    expect(isOver({ startIso: '2026-12-14T11:00:00+05:30', endIso: '2026-12-14T12:00:00+05:30', allDay: false }, NOW)).toBe(true);
    expect(isOver({ startIso: '2026-12-14', endIso: '2026-12-14', allDay: true }, NOW)).toBe(false); // still today
    expect(isOver({ startIso: '2026-12-13', endIso: '2026-12-13', allDay: true }, NOW)).toBe(true);
  });
  it('says how long ago', () => {
    expect(fmtAgo(NOW - 20_000, NOW)).toBe('just now');
    expect(fmtAgo(NOW - 5 * 60_000, NOW)).toBe('5 min ago');
    expect(fmtAgo(NOW - 3 * 3_600_000, NOW)).toBe('3 h ago');
    expect(fmtAgo(Date.parse('2026-12-13T09:00:00+05:30'), NOW)).toBe('yesterday');
    expect(fmtAgo(Date.parse('2026-12-10T09:00:00+05:30'), NOW)).toBe('10 Dec');
  });
  it('shows the time for mail received today, else the date', () => {
    expect(fmtReceived('2026-12-14T14:05:00+05:30', NOW)).toBe('14:05');
    expect(fmtReceived('2026-12-12T14:05:00+05:30', NOW)).toBe('12 Dec');
  });
  it('describes reminder minutes', () => {
    expect([1440, 60, 90, 2880, 0].map(fmtMinutes)).toEqual(['1 day', '1 hour', '90 min', '2 days', 'at start']);
  });
});

describe('fmtShortDay (desktop widget)', () => {
  const now = Date.parse('2026-12-14T10:00:00+05:30'); // a Monday
  it('says Today, a weekday within the week, then a date', () => {
    expect(fmtShortDay('2026-12-14', now)).toBe('Today');
    expect(fmtShortDay('2026-12-15', now)).toBe('Tue');
    expect(fmtShortDay('2026-12-20', now)).toBe('Sun');
    expect(fmtShortDay('2026-12-21', now)).toBe('21 Dec');
  });
});

describe('fmtUnread', () => {
  it('shows the backend cap as 100+', () => {
    expect(fmtUnread(4)).toBe('4');
    expect(fmtUnread(99)).toBe('99');
    expect(fmtUnread(100)).toBe('100+');
  });
});
