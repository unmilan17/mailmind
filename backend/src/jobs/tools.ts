/**
 * Manual tools you run from the Apps Script editor (choose the function in the
 * dropdown, click Run). Each says in its comment whether it writes anything.
 */
import { CONFIG } from '../config';
import { istLabel } from '../core/dates';
import { evaluateEmail } from '../core/filters';
import { ensureCalendarId, findCalendarId } from '../gas/calendar';
import {
  ensureMailMindLabels,
  getAccountEmail,
  getMessage,
  gmailLink,
  listMessageIds,
  modifyLabel,
} from '../gas/gmail';
import { generateJson } from '../gas/llm';
import { PROP, getProp, getSettings, saveSettingsOverride } from '../gas/props';
import { RunLog, getAllRunStatus } from '../gas/runLog';
import { ensureStore, listSuggestions } from '../gas/store';
import {
  DIGEST_HANDLER,
  PROCESS_HANDLER,
  describeTriggers,
  installDigestTrigger,
  installProcessTrigger,
  removeTriggers,
} from '../gas/triggers';
import { ensureApiToken, rotateApiToken } from '../gas/auth';
import { getSummary } from './summaries';
import { cleanEmail, describe, getStartEpochSec } from './common';
import { runPipeline } from './pipeline';
import { labelForwarded } from './forwarded';

// ---------------------------------------------------------------------------
// Phase 1
// ---------------------------------------------------------------------------

/** One-time setup: creates Gmail labels and records the scan start time. Safe to re-run. */
export function runSetup(): void {
  const log = new RunLog('setup', false);
  log.info(`reading mailbox: ${getAccountEmail()}  (if this is the wrong account, see SETUP.md "Wrong account")`);
  const labelId = ensureMailMindLabels();
  log.info(`labels ready: "${CONFIG.labels.processed}" (id ${labelId})`);

  const hadStart = !!getProp(PROP.START_EPOCH);
  const start = getStartEpochSec();
  log.info(
    `${hadStart ? 'scan start already set' : 'scan start set'}: mail received after ${istLabel(start * 1000)} will be processed`,
  );

  const s = getSettings();
  log.info(`dryRun=${s.dryRun}, skipCategories=${s.skipCategories.join(',')}, skipNewsletters=${s.skipNewsletters}`);
  log.finish();
}

/** Logs what the filters + cleaner do with your 20 newest inbox emails. No AI. Writes nothing. */
export function runPreviewRecentEmails(): void {
  const log = new RunLog('previewRecentEmails', true);
  const settings = getSettings();
  const ids = listMessageIds({ query: 'in:inbox', max: CONFIG.gmail.previewCount });

  ids.forEach((id, i) => {
    if (log.elapsedMs() > CONFIG.runtime.maxRunMs) return;
    try {
      const email = getMessage(id);
      const decision = evaluateEmail(email, settings);
      log.info(`#${i + 1} ${describe(email, decision)}${email.hasCalendarInvite ? ' [has .ics invite]' : ''}`);
      log.count(decision ? `skip_${decision.code}` : 'process');
      if (!decision) {
        const text = cleanEmail(email, settings);
        const rawLen = (email.plain || email.html).length;
        log.info(`   open: ${gmailLink(email.threadId)}`);
        log.info(`   raw ${rawLen} → cleaned ${text.length} chars:\n${indent(text.slice(0, 600))}\n`);
      }
    } catch (err) {
      log.error(`message ${id}`, err);
    }
  });
  log.finish();
}

/** Labels your 3 newest inbox emails as processed, so you can see the label in Gmail. */
export function runTestLabeling(): void {
  const log = new RunLog('testLabeling', false);
  const labelId = ensureMailMindLabels();
  const ids = listMessageIds({ query: 'in:inbox', max: 3 });
  modifyLabel(ids, labelId, 'add');
  ids.forEach((id) => log.info(`labeled: "${getMessage(id).subject}"`));
  log.info(`Open Gmail and look for the "${CONFIG.labels.processed}" label. Then run resetProcessedLabels.`);
  log.count('labeled', ids.length);
  log.finish();
}

/** Removes the processed label from every message (undo for testing). */
export function runResetProcessedLabels(): void {
  const log = new RunLog('resetProcessedLabels', false);
  const labelId = ensureMailMindLabels();
  const ids = listMessageIds({ labelIds: [labelId], max: 5000 });
  if (ids.length) modifyLabel(ids, labelId, 'remove');
  log.count('unlabeled', ids.length);
  log.finish();
}

/** Logs mailbox, settings, triggers and the last status of every job. Writes nothing. */
export function runShowStatus(): void {
  const status = {
    mailbox: getAccountEmail(),
    aiProvider: `${CONFIG.ai.provider} / ${CONFIG.ai.providers[CONFIG.ai.provider].model}`,
    aiKeySaved: !!getProp(CONFIG.ai.providers[CONFIG.ai.provider].keyProperty),
    calendarId: findCalendarId(),
    triggers: describeTriggers(),
    settings: getSettings(),
    runs: getAllRunStatus(),
  };
  console.log(JSON.stringify(status, null, 2));
}

// ---------------------------------------------------------------------------
// Phase 2
// ---------------------------------------------------------------------------

/** Checks your AI key with one tiny request and logs the raw reply. Writes nothing. */
export function runTestAi(): void {
  const log = new RunLog('testAi', true);
  try {
    const res = generateJson({
      system: 'You answer with JSON only.',
      user: 'Reply with {"ok": true, "model_says": "<one short greeting>"}',
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, model_says: { type: 'string' } },
        required: ['ok', 'model_says'],
      },
    });
    log.info(`provider=${res.provider} model=${res.model} status="${res.status}"`);
    log.info(`text: ${res.text}`);
    log.info(`raw HTTP body (first 1500 chars):\n${res.raw.slice(0, 1500)}`);
    if (!res.text) log.error('testAi', 'reply contained no text; send me the raw body above');
  } catch (err) {
    log.error('testAi', err);
  }
  log.finish();
}

/**
 * THE PHASE 2 TEST. Runs the full pipeline (filters, AI, event decisions,
 * duplicate check) on your 20 newest inbox emails. Writes NOTHING: no labels,
 * no events, no sheet rows. Uses ~3 AI calls.
 */
export function runDryRunLast20(): void {
  const log = new RunLog('dryRunLast20', true);
  try {
    const ids = listMessageIds({ query: 'in:inbox', max: 20 });
    runPipeline(ids, { dryRun: true, settings: getSettings(), log });
  } catch (err) {
    log.error('dry run', err);
  }
  log.finish();
}

/** Turns on real writes and the 15-minute schedule. Creates the calendar and sheet. */
export function runGoLive(): void {
  const log = new RunLog('goLive', false);
  if (!getProp(CONFIG.ai.providers[CONFIG.ai.provider].keyProperty)) {
    log.error('goLive', 'No AI key saved yet. Do SETUP.md step 2.2 first.');
    log.finish(false);
    return;
  }
  const calendarId = ensureCalendarId();
  log.info(`calendar "${CONFIG.events.calendarName}" ready (${calendarId})`);
  log.info(`data sheet ready: ${ensureStore()}`);
  saveSettingsOverride({ dryRun: false });
  installProcessTrigger();
  installDigestTrigger();
  log.info(`LIVE: processNewMail now runs every ${CONFIG.triggers.processEveryMinutes} minutes.`);
  log.info(`The daily digest is built every morning between ${CONFIG.triggers.digestHour}:00 and ${CONFIG.triggers.digestHour}:59 IST.`);
  log.info(`It will first catch up on mail since ${istLabel(getStartEpochSec() * 1000)}.`);
  log.finish();
}

/** Stops the schedule and switches back to dry-run. Nothing is deleted. */
export function runPause(): void {
  const log = new RunLog('pause', false);
  const removed = removeTriggers(PROCESS_HANDLER) + removeTriggers(DIGEST_HANDLER);
  saveSettingsOverride({ dryRun: true });
  log.info(`paused: removed ${removed} trigger(s), dryRun=true`);
  log.finish();
}

/** Logs pending suggested events (approve/reject arrives with the app in Phase 3/4). */
export function runListSuggestions(): void {
  const pending = listSuggestions('pending');
  console.log(`${pending.length} pending suggestion(s)`);
  pending.forEach((s) =>
    console.log(`- ${s.title} | ${s.when} | ${Math.round(s.confidence * 100)}% | from "${s.subject}" | id ${s.id}`),
  );
}

// ---------------------------------------------------------------------------
// Phase 3
// ---------------------------------------------------------------------------

/** Creates the API's secret token (if missing) and the data sheet. Safe to re-run. */
export function runSetupApi(): void {
  const log = new RunLog('setupApi', false);
  const created = ensureApiToken();
  log.info(created ? 'New API token created.' : 'API token already exists (unchanged).');
  log.info(`Find it in ⚙ Project Settings → Script Properties → ${CONFIG.api.tokenProperty}. Treat it like a password.`);
  log.info(`Data sheet: ${ensureStore()}`);
  log.info('Next: deploy the Web App (SETUP.md step 3.2).');
  log.finish();
}

/** Replaces the API token (use if it leaked). Every app must be given the new one. */
export function runRotateApiToken(): void {
  const log = new RunLog('rotateApiToken', false);
  rotateApiToken();
  log.info(`New token saved in Script Properties → ${CONFIG.api.tokenProperty}. Update it in your apps.`);
  log.finish();
}

/** Logs the last-24-hours summary as text (same data the app shows). Uses ≤1 AI call, cached. */
export function runPreviewSummary(): void {
  const s = getSummary({ kind: 'last24h' });
  const out: string[] = [];
  out.push(`=== ${s.range.label}: ${s.totals.emails} emails (${s.totals.analysed} analysed, ${s.totals.skipped} skipped) ===`);
  if (s.overview) out.push(`\n${s.overview}`);
  out.push(`\n⚑ NEEDS ACTION (${s.needsAction.length})`);
  s.needsAction.forEach((l) => out.push(`  • ${l.from}: ${l.action || l.gist}`));
  s.groups.forEach((g) => {
    out.push(`\n${g.category} (${g.count})`);
    g.emails.forEach((l) => out.push(`  • ${l.from}: ${l.gist}`));
  });
  out.push(`\n(Data since ${istLabel(Date.parse(s.dataSinceIso))})`);
  console.log(out.join('\n'));
}

/**
 * Labels ALL existing forwarded mail (any date) with settings.forwardedLabel.
 * New forwarded mail is labelled automatically by processNewMail. Safe to re-run.
 */
export function runLabelForwardedMail(): void {
  const settings = getSettings();
  const log = new RunLog('labelForwardedMail', false);
  if (!settings.forwardedFrom.length) {
    log.error('setup', 'No forwarding address set. Add  "forwardedFrom": ["your.college@address"]  to MM_SETTINGS (SETUP.md step 0.2).');
    log.finish();
    return;
  }
  log.info(`Labelling mail delivered to ${settings.forwardedFrom.join(', ')} as "${settings.forwardedLabel}" …`);
  let total = 0;
  // 500 per round; stop when nothing is left or time runs short.
  while (log.elapsedMs() < CONFIG.runtime.maxRunMs) {
    const n = labelForwarded({ ...settings, dryRun: false }, log, [], 500);
    total += n;
    if (n < 500) break;
  }
  log.info(`Done: ${total} message(s) labelled. Run again if it says it ran out of time.`);
  if (log.elapsedMs() >= CONFIG.runtime.maxRunMs) log.hasMore = true;
  log.finish();
}

function indent(text: string): string {
  return text
    .split('\n')
    .map((l) => `      ${l}`)
    .join('\n');
}
