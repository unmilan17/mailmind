/**
 * The scheduled job (every 15 minutes once you go live): process mail that
 * arrived since setup and isn't labeled MailMind/Processed yet.
 */
import { CONFIG } from '../config';
import { buildScanQuery } from '../core/gmailQuery';
import { ensureMailMindLabels, listMessageIds, modifyLabel } from '../gas/gmail';
import type { Settings } from '../config';
import { getSettings } from '../gas/props';
import { RunLog } from '../gas/runLog';
import { getStartEpochSec } from './common';
import { labelForwarded } from './forwarded';
import { runPipeline } from './pipeline';

export function runProcessNewMail(): void {
  const settings = getSettings();
  const dryRun = settings.dryRun;
  const log = new RunLog('processNewMail', dryRun);

  // Prevent two runs (e.g. trigger + manual) from handling the same mail.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(CONFIG.runtime.lockWaitMs)) {
    log.note = 'another run is in progress; skipped';
    log.finish(true);
    return;
  }

  try {
    const processedLabelId = ensureMailMindLabels();
    const query = buildScanQuery({
      baseQuery: CONFIG.gmail.baseQuery,
      processedLabel: CONFIG.labels.processed,
      skipCategories: settings.skipCategories,
      afterEpochSec: getStartEpochSec(),
    });
    const ids = listMessageIds({ query, max: CONFIG.gmail.maxMessagesPerRun });
    log.count('found', ids.length);
    if (!ids.length) {
      log.note = 'no new mail';
      safeLabelForwarded(settings, log);
      return;
    }
    log.info(`query: ${query}`);

    const result = runPipeline(ids, { dryRun, settings, log });
    log.hasMore = result.stoppedEarly || ids.length >= CONFIG.gmail.maxMessagesPerRun;

    if (dryRun) {
      log.info(`DRY RUN: would label ${result.doneIds.length} message(s) as ${CONFIG.labels.processed}`);
    } else if (result.doneIds.length) {
      // Only fully handled mail is labeled; anything that failed is retried next run.
      modifyLabel(result.doneIds, processedLabelId, 'add');
      log.count('labeled', result.doneIds.length);
    }
    safeLabelForwarded(settings, log, result.forwardedIds);
  } catch (err) {
    log.error('run failed', err);
  } finally {
    lock.releaseLock();
    log.finish();
  }
}

/** Forwarded-mail labelling is a side job: its failure must not fail the run. */
function safeLabelForwarded(settings: Settings, log: RunLog, ids: string[] = []): void {
  try {
    labelForwarded(settings, log, ids);
  } catch (err) {
    log.error('forwarded label', err);
  }
}
