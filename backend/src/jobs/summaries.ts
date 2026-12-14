/**
 * Summaries for any time window, and the daily 8:00 IST digest.
 *
 * Cost model: the grouped list is built from the sheet (no AI). The optional
 * AI overview is cached by a hash of its input, so asking again for the same
 * emails, or reopening the app, never calls the AI twice.
 */
import type { Summary, SummaryRange } from '@mailmind/shared';
import { CONFIG } from '../config';
import { istDate, istLabel } from '../core/dates';
import {
  OVERVIEW_SCHEMA,
  OVERVIEW_SYSTEM_PROMPT,
  buildOverviewInput,
  buildSummary,
  resolveRange,
} from '../core/summary';
import { parseJsonLoose } from '../core/extraction';
import { generateJson } from '../gas/llm';
import { RunLog } from '../gas/runLog';
import { getCache, listEmailRecords, pruneCache, pruneEmailRecords, putCache } from '../gas/store';
import { getStartEpochSec } from './common';
import { runProcessNewMail } from './processMail';

const DIGEST_KEY = 'digest:latest';

function md5Hex(text: string): string {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text, Utilities.Charset.UTF_8)
    .map((b) => ((b + 256) % 256).toString(16).padStart(2, '0'))
    .join('');
}

/** AI overview for a summary, from cache when possible. Never throws: "" on failure. */
function overviewFor(summary: Summary, forceRefresh: boolean): string {
  if (!CONFIG.summary.aiOverview || summary.totals.analysed === 0) return '';
  // The hour (not the minute) so the cached overview is reused within the hour.
  const hourMs = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const input = `Now: ${istLabel(hourMs)}
${buildOverviewInput(summary, CONFIG.summary.overviewMaxLines)}`;
  const key = `overview:${md5Hex(input)}`;
  if (!forceRefresh) {
    const cached = getCache(key);
    if (cached !== null) return cached;
  }
  try {
    const res = generateJson({ system: OVERVIEW_SYSTEM_PROMPT, user: input, schema: OVERVIEW_SCHEMA });
    const data = parseJsonLoose(res.text) as { overview?: unknown };
    const overview = typeof data.overview === 'string' ? data.overview.trim().slice(0, 600) : '';
    if (overview) putCache(key, overview);
    return overview;
  } catch (err) {
    console.warn(`[summary] overview skipped: ${err instanceof Error ? err.message : String(err)}`);
    return '';
  }
}

/** Summary for a time window (see SummaryRange). Throws BadRequestError on a bad range. */
export function getSummary(range: SummaryRange, opts: { refresh?: boolean; withOverview?: boolean } = {}): Summary {
  const now = Date.now();
  const window = resolveRange(range, now, CONFIG.summary.maxCustomDays);
  const emails = listEmailRecords(window.fromMs, window.toMs);
  const summary = buildSummary(emails, window, now, getStartEpochSec() * 1000);
  if (opts.withOverview !== false) summary.overview = overviewFor(summary, !!opts.refresh);
  return summary;
}

/** The latest stored daily digest, or null if none has been generated yet. */
export function getLatestDigest(): Summary | null {
  const raw = getCache(DIGEST_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Summary;
  } catch {
    return null;
  }
}

/**
 * Daily trigger (around 08:00 IST): catch up on mail, build the last-24-hours
 * digest with an overview, store it, and tidy old data.
 */
export function runDailyDigest(): void {
  // 1. Process anything that arrived since the last 15-minute run.
  runProcessNewMail();

  const log = new RunLog('dailyDigest', false);
  try {
    const digest = getSummary({ kind: 'last24h' }, { withOverview: true });
    digest.range.label = `Daily digest · ${istDate(Date.now())}`;
    putCache(DIGEST_KEY, JSON.stringify(digest));
    log.count('emails', digest.totals.emails);
    log.count('needs_action', digest.totals.needsAction);
    log.info(`digest saved: ${digest.totals.emails} emails, ${digest.totals.needsAction} need action`);
    if (digest.overview) log.info(`overview: ${digest.overview}`);

    // 2. Housekeeping.
    const cutoff = Date.now() - CONFIG.store.retentionDays * 86_400_000;
    log.count('pruned_emails', pruneEmailRecords(cutoff));
    log.count('pruned_cache', pruneCache());
  } catch (err) {
    log.error('digest', err);
  }
  log.finish();
}
