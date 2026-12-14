import { describe, expect, it } from 'vitest';
import {
  addDays,
  buildDateHints,
  describeWhen,
  istDate,
  istDayStartMs,
  istIso,
  istLabel,
  parseIsoDate,
} from '../src/core/dates';

// 2026-12-09 14:30 IST = 09:00 UTC (a Wednesday)
const SENT = Date.UTC(2026, 11, 9, 9, 0);

describe('IST formatting', () => {
  it('formats instants in IST', () => {
    expect(istDate(SENT)).toBe('2026-12-09');
    expect(istLabel(SENT)).toBe('Wednesday 2026-12-09 14:30 IST');
    expect(istIso(SENT)).toBe('2026-12-09T14:30:00+05:30');
  });
  it('rolls over the date at IST midnight, not UTC midnight', () => {
    // 19:00 UTC on Dec 9 is already 00:30 on Dec 10 in India.
    expect(istDate(Date.UTC(2026, 11, 9, 19, 0))).toBe('2026-12-10');
  });
  it('istDayStartMs is 00:00 IST', () => {
    expect(new Date(istDayStartMs('2026-12-10')).toISOString()).toBe('2026-12-09T18:30:00.000Z');
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); // leap year
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('parseIsoDate', () => {
  it('parses plain dates as all-day', () => {
    expect(parseIsoDate('2026-12-20')).toEqual({ kind: 'date', date: '2026-12-20' });
  });
  it('parses offsets, Z and missing offset (= IST)', () => {
    const want = Date.UTC(2026, 11, 16, 5, 30); // 11:00 IST
    expect(parseIsoDate('2026-12-16T11:00:00+05:30')).toEqual({ kind: 'datetime', ms: want });
    expect(parseIsoDate('2026-12-16T11:00+0530')).toEqual({ kind: 'datetime', ms: want });
    expect(parseIsoDate('2026-12-16T05:30:00Z')).toEqual({ kind: 'datetime', ms: want });
    expect(parseIsoDate('2026-12-16T11:00')).toEqual({ kind: 'datetime', ms: want });
    expect(parseIsoDate('2026-12-16 11:00:00.000')).toEqual({ kind: 'datetime', ms: want });
  });
  it('handles other timezones (e.g. a flight landing in Dubai)', () => {
    expect(parseIsoDate('2026-12-20T09:15:00+04:00')).toEqual({ kind: 'datetime', ms: Date.UTC(2026, 11, 20, 5, 15) });
  });
  it('rejects impossible or malformed input', () => {
    for (const bad of ['', 'tomorrow', '2026-02-30', '2026-13-01', '2026-12-16T25:00', '2026-12-16T10:61', '16/12/2026', '2026-12-16T10:00+15:00']) {
      expect(parseIsoDate(bad)).toBeNull();
    }
  });
});

describe('buildDateHints', () => {
  it('lists the next 14 days with correct weekdays', () => {
    const hints = buildDateHints(SENT).split(', ');
    expect(hints).toHaveLength(14);
    expect(hints[0]).toBe('Thu 2026-12-10');
    expect(hints[5]).toBe('Tue 2026-12-15'); // "next Tuesday" from a Wednesday
    expect(hints[13]).toBe('Wed 2026-12-23');
  });
  it('uses the IST date even late at night UTC', () => {
    expect(buildDateHints(Date.UTC(2026, 11, 31, 20, 0), 1)).toBe('Sat 2027-01-02');
  });
});

describe('describeWhen', () => {
  it('describes timed and all-day events', () => {
    const start = Date.UTC(2026, 11, 16, 5, 30);
    expect(
      describeWhen({ allDay: false, startMs: start, endMs: start + 3600_000, startDate: '', endDateExclusive: '' }),
    ).toBe('Wed 2026-12-16 11:00–12:00 IST');
    expect(
      describeWhen({ allDay: true, startMs: 0, endMs: 0, startDate: '2026-12-20', endDateExclusive: '2026-12-21' }),
    ).toBe('2026-12-20 (all day)');
    expect(
      describeWhen({ allDay: true, startMs: 0, endMs: 0, startDate: '2026-12-20', endDateExclusive: '2026-12-23' }),
    ).toBe('2026-12-20 → 2026-12-22 (all day)');
  });
});
