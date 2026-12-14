import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/config';
import { mergeSettings } from '../src/core/settings';

describe('mergeSettings', () => {
  it('returns a copy of the defaults when there is no override', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, null);
    expect(s).toEqual(DEFAULT_SETTINGS);
    s.senderBlocklist.push('x');
    expect(DEFAULT_SETTINGS.senderBlocklist).toEqual([]);
  });

  it('ignores invalid JSON, wrong types and unknown keys', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, '{not json')).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings(DEFAULT_SETTINGS, '[1,2]')).toEqual(DEFAULT_SETTINGS);
    const s = mergeSettings(DEFAULT_SETTINGS, JSON.stringify({ dryRun: 'no', foo: 1, senderBlocklist: [1] }));
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it('applies valid overrides and normalises lists', () => {
    const s = mergeSettings(
      DEFAULT_SETTINGS,
      JSON.stringify({
        dryRun: false,
        senderBlocklist: [' Spam.com ', 'spam.com', ''],
        skipCategories: ['CATEGORY_UPDATES', 'NOT_A_CATEGORY'],
      }),
    );
    expect(s.dryRun).toBe(false);
    expect(s.senderBlocklist).toEqual(['spam.com']);
    expect(s.skipCategories).toEqual(['CATEGORY_UPDATES']);
  });

  it('clamps thresholds and keeps suggest ≤ auto-add', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, JSON.stringify({ autoAddConfidence: 1.7, suggestConfidence: -1 }));
    expect(s.autoAddConfidence).toBe(1);
    expect(s.suggestConfidence).toBe(0);
    const t = mergeSettings(DEFAULT_SETTINGS, JSON.stringify({ autoAddConfidence: 0.6, suggestConfidence: 0.9 }));
    expect(t.suggestConfidence).toBe(0.6);
  });

  it('keeps reader names as typed (trimmed, deduped, too-short dropped)', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, JSON.stringify({ readerNames: [' Asha Rao ', 'Asha Rao', '23EE0001', 'ab'] }));
    expect(s.readerNames).toEqual(['Asha Rao', '23EE0001']);
  });

  it('limits reminders to Google Calendar rules', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, JSON.stringify({ reminderMinutes: [10, -5, 99999, 30.4, 1, 2, 3, 4] }));
    expect(s.reminderMinutes).toEqual([10, 30, 1, 2, 3]);
  });
});
