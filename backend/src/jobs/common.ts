/**
 * Small helpers shared by the jobs.
 */
import { CONFIG, type Settings } from '../config';
import { cleanEmailBody } from '../core/clean';
import { istLabel } from '../core/dates';
import type { EmailMessage, SkipReason } from '../core/types';
import { PROP, getProp, setProp } from '../gas/props';

/** Start of the scan window. Set once at setup; falls back to the lookback window. */
export function getStartEpochSec(): number {
  const stored = Number(getProp(PROP.START_EPOCH));
  if (stored > 0) return stored;
  const start = Math.floor(Date.now() / 1000) - CONFIG.gmail.initialLookbackHours * 3600;
  setProp(PROP.START_EPOCH, String(start));
  return start;
}

export function cleanEmail(email: EmailMessage, settings: Settings): string {
  return cleanEmailBody(
    { plain: email.plain, html: email.html, subject: email.subject },
    {
      maxChars: CONFIG.cleaning.maxCharsPerEmail,
      maxUrlLength: CONFIG.cleaning.maxUrlLength,
      readerNames: settings.readerNames,
    },
  );
}

/** One-line description used in logs. */
export function describe(email: EmailMessage, decision: SkipReason | null): string {
  const verdict = decision ? `SKIP (${decision.code}: ${decision.detail})` : 'PROCESS';
  return `${istLabel(email.receivedAtMs)} | ${verdict} | from ${email.fromEmail} | "${email.subject}"`;
}
