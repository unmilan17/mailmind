/**
 * Merging user overrides (JSON from Script Properties) onto the defaults.
 * Pure: no Apps Script APIs, so it is unit-tested in Node.
 */
import type { GmailCategory, Settings } from '../config';

const VALID_CATEGORIES: readonly GmailCategory[] = [
  'CATEGORY_PROMOTIONS',
  'CATEGORY_SOCIAL',
  'CATEGORY_UPDATES',
  'CATEGORY_FORUMS',
];

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

const isNumberArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x));

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Returns defaults with valid overrides applied. Unknown keys and values of the
 * wrong type are ignored (never throws), so a bad settings save can't break runs.
 */
export function mergeSettings(defaults: Settings, overrideJson: string | null | undefined): Settings {
  const out: Settings = {
    ...defaults,
    senderBlocklist: [...defaults.senderBlocklist],
    senderAllowlist: [...defaults.senderAllowlist],
    skipCategories: [...defaults.skipCategories],
    newsletterRescueKeywords: [...defaults.newsletterRescueKeywords],
    reminderMinutes: [...defaults.reminderMinutes],
    readerNames: [...defaults.readerNames],
    forwardedFrom: [...defaults.forwardedFrom],
  };
  if (!overrideJson) return out;

  let raw: unknown;
  try {
    raw = JSON.parse(overrideJson);
  } catch {
    return out;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const o = raw as Record<string, unknown>;

  if (typeof o.dryRun === 'boolean') out.dryRun = o.dryRun;
  if (typeof o.skipNewsletters === 'boolean') out.skipNewsletters = o.skipNewsletters;
  if (typeof o.skipCalendarInvites === 'boolean') out.skipCalendarInvites = o.skipCalendarInvites;
  if (isStringArray(o.senderBlocklist)) out.senderBlocklist = cleanList(o.senderBlocklist);
  if (isStringArray(o.senderAllowlist)) out.senderAllowlist = cleanList(o.senderAllowlist);
  if (isStringArray(o.newsletterRescueKeywords)) out.newsletterRescueKeywords = cleanList(o.newsletterRescueKeywords);
  if (isStringArray(o.skipCategories)) {
    out.skipCategories = o.skipCategories.filter((c): c is GmailCategory =>
      (VALID_CATEGORIES as readonly string[]).includes(c),
    );
  }
  if (typeof o.autoAddConfidence === 'number' && Number.isFinite(o.autoAddConfidence)) {
    out.autoAddConfidence = clamp01(o.autoAddConfidence);
  }
  if (typeof o.suggestConfidence === 'number' && Number.isFinite(o.suggestConfidence)) {
    out.suggestConfidence = clamp01(o.suggestConfidence);
  }
  if (isStringArray(o.readerNames)) {
    // Names keep their case (they are shown to the AI); just trim and dedupe.
    out.readerNames = [...new Set(o.readerNames.map((s) => s.trim()).filter((s) => s.length >= 3))].slice(0, 10);
  }
  if (typeof o.uncommittedMaxConfidence === 'number' && Number.isFinite(o.uncommittedMaxConfidence)) {
    out.uncommittedMaxConfidence = clamp01(o.uncommittedMaxConfidence);
  }
  if (isStringArray(o.forwardedFrom)) out.forwardedFrom = cleanList(o.forwardedFrom).filter((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a));
  if (typeof o.forwardedLabel === 'string') {
    const label = o.forwardedLabel.trim();
    // Never let it collide with MailMind's own label tree.
    if (label && label.length <= 40 && !/^mailmind(\/|$)/i.test(label)) out.forwardedLabel = label;
  }
  // Keep thresholds consistent: suggest must never exceed auto-add.
  if (out.suggestConfidence > out.autoAddConfidence) out.suggestConfidence = out.autoAddConfidence;

  if (isNumberArray(o.reminderMinutes)) {
    // Google Calendar allows at most 5 reminders, each 0..40320 minutes (4 weeks).
    out.reminderMinutes = o.reminderMinutes
      .map((m) => Math.round(m))
      .filter((m) => m >= 0 && m <= 40320)
      .slice(0, 5);
  }
  return out;
}

function cleanList(list: string[]): string[] {
  return [...new Set(list.map((s) => s.trim().toLowerCase()).filter(Boolean))];
}
