/**
 * Time-driven triggers (Apps Script's built-in scheduler).
 */
import { CONFIG } from '../config';

export const PROCESS_HANDLER = 'processNewMail';
export const DIGEST_HANDLER = 'dailyDigest';

export function removeTriggers(handler: string): number {
  let removed = 0;
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(t);
      removed++;
    }
  });
  return removed;
}

/** (Re)installs the every-15-minutes mail trigger. Never creates duplicates. */
export function installProcessTrigger(): void {
  removeTriggers(PROCESS_HANDLER);
  ScriptApp.newTrigger(PROCESS_HANDLER).timeBased().everyMinutes(CONFIG.triggers.processEveryMinutes).create();
}

/**
 * (Re)installs the daily digest trigger. Apps Script runs it somewhere within
 * the chosen hour (e.g. 08:00–08:59 IST); it can't promise an exact minute.
 */
export function installDigestTrigger(): void {
  removeTriggers(DIGEST_HANDLER);
  ScriptApp.newTrigger(DIGEST_HANDLER)
    .timeBased()
    .atHour(CONFIG.triggers.digestHour)
    .nearMinute(0)
    .everyDays(1)
    .inTimezone(CONFIG.timezone)
    .create();
}

export function describeTriggers(): string[] {
  return ScriptApp.getProjectTriggers().map((t) => `${t.getHandlerFunction()} (${String(t.getEventType())})`);
}
