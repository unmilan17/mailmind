import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/config';
import { decideEvent } from '../src/core/decide';
import type { ExtractedEvent } from '../src/core/types';

const NOW = Date.UTC(2026, 11, 9, 9, 0);
const HOUR = 3600_000;
const ev = (over: Partial<ExtractedEvent> = {}): ExtractedEvent => ({
  title: 'X',
  allDay: false,
  startMs: NOW + 24 * HOUR,
  endMs: NOW + 25 * HOUR,
  startDate: '',
  endDateExclusive: '',
  location: '',
  meetingLink: '',
  confidence: 0.9,
  committed: true,
  category: 'meeting',
  sourceSummary: '',
  ...over,
});
const ctx = { nowMs: NOW, emailHasCalendarInvite: false, maxDaysAhead: 730 };

describe('decideEvent', () => {
  it('uses the confidence thresholds (0.8 / 0.5)', () => {
    expect(decideEvent(ev({ confidence: 0.8 }), DEFAULT_SETTINGS, ctx).action).toBe('create');
    expect(decideEvent(ev({ confidence: 0.79 }), DEFAULT_SETTINGS, ctx).action).toBe('suggest');
    expect(decideEvent(ev({ confidence: 0.5 }), DEFAULT_SETTINGS, ctx).action).toBe('suggest');
    expect(decideEvent(ev({ confidence: 0.49 }), DEFAULT_SETTINGS, ctx).action).toBe('ignore');
  });
  it('caps events the reader is not committed to, so they become suggestions', () => {
    const d = decideEvent(ev({ confidence: 0.95, committed: false }), DEFAULT_SETTINGS, ctx);
    expect(d).toEqual({ action: 'suggest', reason: 'confidence 70%, not personally committed' });
    expect(decideEvent(ev({ confidence: 0.4, committed: false }), DEFAULT_SETTINGS, ctx).action).toBe('ignore');
  });
  it('honours custom thresholds', () => {
    const s = { ...DEFAULT_SETTINGS, autoAddConfidence: 0.95 };
    expect(decideEvent(ev({ confidence: 0.9 }), s, ctx).action).toBe('suggest');
  });
  it('ignores events that are over, but keeps ones in progress', () => {
    expect(decideEvent(ev({ startMs: NOW - 2 * HOUR, endMs: NOW - HOUR }), DEFAULT_SETTINGS, ctx).reason).toBe('already over');
    expect(decideEvent(ev({ startMs: NOW - HOUR, endMs: NOW + HOUR }), DEFAULT_SETTINGS, ctx).action).toBe('create');
  });
  it('ignores implausibly far dates', () => {
    expect(decideEvent(ev({ startMs: NOW + 800 * 24 * HOUR, endMs: NOW + 801 * 24 * HOUR }), DEFAULT_SETTINGS, ctx).action).toBe('ignore');
  });
  it('skips emails with calendar invites unless that setting is off', () => {
    const c = { ...ctx, emailHasCalendarInvite: true };
    expect(decideEvent(ev(), DEFAULT_SETTINGS, c).action).toBe('ignore');
    expect(decideEvent(ev(), { ...DEFAULT_SETTINGS, skipCalendarInvites: false }, c).action).toBe('create');
  });
});
