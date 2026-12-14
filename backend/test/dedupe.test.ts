import { describe, expect, it } from 'vitest';
import { findDuplicate, normalizeTitle, titlesSimilar, type EventKey } from '../src/core/dedupe';

const T = Date.UTC(2026, 11, 16, 5, 30);
const key = (over: Partial<EventKey> = {}): EventKey => ({
  title: 'Interview with Acme',
  allDay: false,
  startMs: T,
  startDate: '',
  messageId: 'm1',
  ...over,
});

describe('normalizeTitle', () => {
  it('strips prefixes, punctuation and case', () => {
    expect(normalizeTitle('Re: Fwd: Reminder: Interview – Acme (Round 2)!')).toBe('interview acme round 2');
  });
});

describe('titlesSimilar', () => {
  it('matches equal, contained and mostly-overlapping titles', () => {
    expect(titlesSimilar('Interview with Acme', 'interview with ACME')).toBe(true);
    expect(titlesSimilar('Acme interview', 'Reminder: Acme interview round 2')).toBe(true);
    expect(titlesSimilar('DSA assignment 3 deadline', 'Deadline: DSA assignment 3')).toBe(true);
  });
  it('does not match different things', () => {
    expect(titlesSimilar('Interview with Acme', 'Dentist appointment')).toBe(false);
    expect(titlesSimilar('Exam', 'Exam results')).toBe(false); // too short to use "contains"
    expect(titlesSimilar('', 'x')).toBe(false);
  });
});

describe('findDuplicate', () => {
  it('finds the same message at the same time even if the title changed', () => {
    const existing = [key({ title: 'Totally different words' })];
    expect(findDuplicate(key(), existing)).toBe(existing[0]);
  });
  it('finds a similar title at the same time from another email', () => {
    const existing = [key({ messageId: 'm2', title: 'Reminder: Interview with Acme' })];
    expect(findDuplicate(key(), existing)).toBe(existing[0]);
  });
  it('allows the same title at a different time (e.g. recurring class)', () => {
    expect(findDuplicate(key(), [key({ messageId: 'm2', startMs: T + 7 * 86_400_000 })])).toBeNull();
  });
  it('respects the time window', () => {
    expect(findDuplicate(key(), [key({ messageId: 'm2', startMs: T + 60_000 })], 1)).not.toBeNull();
    expect(findDuplicate(key(), [key({ messageId: 'm2', startMs: T + 120_000 })], 1)).toBeNull();
  });
  it('compares all-day events by date, and never matches timed with all-day', () => {
    const day = key({ allDay: true, startMs: 0, startDate: '2026-12-20', title: 'Electricity bill due' });
    expect(findDuplicate(day, [{ ...day, messageId: 'm9' }])).not.toBeNull();
    expect(findDuplicate(day, [{ ...day, startDate: '2026-12-21' }])).toBeNull();
    expect(findDuplicate(key(), [{ ...day, title: 'Interview with Acme' }])).toBeNull();
  });
  it('returns null with nothing to compare', () => {
    expect(findDuplicate(key(), [])).toBeNull();
  });
});
