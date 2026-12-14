/**
 * The processing pipeline shared by the scheduled job and the dry-run tool:
 *
 *   fetch → filter → clean → AI (batched) → decide per event → dedupe
 *   → create event / save suggestion → save gist
 *
 * In dry-run mode every write is replaced by a log line ("WOULD CREATE …").
 */
import { CONFIG, type Settings } from '../config';
import { describeWhen } from '../core/dates';
import { decideEvent, readerNotInPeopleList } from '../core/decide';
import { findDuplicate, type EventKey } from '../core/dedupe';
import { evaluateEmail } from '../core/filters';
import { isForwardedFrom } from '../core/forwarded';
import { SKIPPED_CATEGORY } from '@mailmind/shared';
import type { EmailAnalysis, EmailMessage, ExtractedEvent } from '../core/types';
import { createEvent, ensureCalendarId, findCalendarId, findPossibleDuplicates } from '../gas/calendar';
import { getMessage, gmailLink } from '../gas/gmail';
import { AiSetupError, RateLimitError } from '../gas/llm';
import type { RunLog } from '../gas/runLog';
import type { StoredEmail } from '../core/summary';
import { saveEmailRecords, saveSuggestion } from '../gas/store';
import { analyzeBatch } from './analyze';
import { cleanEmail, describe } from './common';

export interface PipelineOptions {
  dryRun: boolean;
  settings: Settings;
  log: RunLog;
}

export interface PipelineResult {
  /** Message ids fully handled (safe to label as processed). */
  doneIds: string[];
  /** True if we stopped early (time budget / rate limit); the rest waits for the next run. */
  stoppedEarly: boolean;
  /** Messages whose headers show they came through auto-forwarding (settings.forwardedFrom). */
  forwardedIds: string[];
}

interface Ctx extends PipelineOptions {
  calendarId: string | null;
  /** Events created in this run (so two emails in one run can't add the same event twice). */
  createdThisRun: EventKey[];
}

const timeLeft = (log: RunLog) => log.elapsedMs() < CONFIG.runtime.maxRunMs;

export function runPipeline(ids: string[], opts: PipelineOptions): PipelineResult {
  const { log, settings } = opts;
  const doneIds: string[] = [];
  const kept: { email: EmailMessage; text: string }[] = [];
  const records: StoredEmail[] = [];
  const forwardedIds: string[] = [];

  // 1. Fetch, filter, clean.
  for (const id of ids) {
    if (!timeLeft(log)) return { doneIds, stoppedEarly: true, forwardedIds };
    try {
      const email = getMessage(id);
      if (isForwardedFrom(email.headers, settings.forwardedFrom)) forwardedIds.push(id);
      const skip = evaluateEmail(email, settings);
      log.info(describe(email, skip));
      if (skip) {
        log.count(`skipped_${skip.code}`);
        doneIds.push(id); // skipped mail is "done": labeled so it is never fetched again
        // Kept in the sheet too, so summaries can count it (no AI involved).
        records.push(toRecord(email, { category: SKIPPED_CATEGORY, gist: `skipped: ${skip.code} (${skip.detail})`, needsAction: false, action: '', eventCount: 0 }));
      } else {
        kept.push({ email, text: cleanEmail(email, settings) });
      }
    } catch (err) {
      log.error(`fetch ${id}`, err);
    }
  }
  if (!kept.length) {
    if (!opts.dryRun) saveEmailRecords(records);
    return { doneIds, stoppedEarly: false, forwardedIds };
  }

  const ctx: Ctx = {
    ...opts,
    // Dry run never creates the calendar; it only reads it if it already exists.
    calendarId: opts.dryRun ? findCalendarId() : ensureCalendarId(),
    createdThisRun: [],
  };

  // 2. AI in batches.
  let stoppedEarly = false;
  for (let i = 0; i < kept.length; i += CONFIG.ai.emailsPerCall) {
    if (!timeLeft(log)) {
      stoppedEarly = true;
      break;
    }
    const batch = kept.slice(i, i + CONFIG.ai.emailsPerCall);
    let analyses: Map<string, EmailAnalysis>;
    try {
      analyses = analyzeBatch(
        batch.map(({ email, text }) => ({
          id: email.id,
          receivedAtMs: email.receivedAtMs,
          from: email.from,
          subject: email.subject,
          text,
        })),
        settings.readerNames,
        log,
      );
    } catch (err) {
      log.error('AI call', err);
      if (err instanceof RateLimitError || err instanceof AiSetupError) {
        stoppedEarly = true;
        break; // no point trying the next batch
      }
      continue;
    }

    // 3. Act on each email's analysis.
    for (const { email } of batch) {
      const analysis = analyses.get(email.id);
      if (!analysis) {
        log.error(`email ${email.id}`, 'AI returned no result; will retry next run');
        continue;
      }
      try {
        handleAnalysis(email, analysis, ctx);
        records.push(
          toRecord(email, {
            category: analysis.category,
            gist: analysis.gist,
            needsAction: analysis.needsAction,
            action: analysis.action,
            eventCount: analysis.events.length,
          }),
        );
        doneIds.push(email.id);
        log.count('analysed');
      } catch (err) {
        log.error(`email ${email.id} "${email.subject}"`, err);
      }
    }
  }

  if (!opts.dryRun) saveEmailRecords(records);
  return { doneIds, stoppedEarly, forwardedIds };
}

function toRecord(
  email: EmailMessage,
  r: Pick<StoredEmail, 'category' | 'gist' | 'needsAction' | 'action' | 'eventCount'>,
): StoredEmail {
  return {
    messageId: email.id,
    threadId: email.threadId,
    receivedMs: email.receivedAtMs,
    fromEmail: email.fromEmail,
    fromName: email.fromName,
    subject: email.subject,
    link: gmailLink(email.threadId),
    ...r,
  };
}

function keyOf(ev: ExtractedEvent, messageId: string): EventKey {
  return { title: ev.title, allDay: ev.allDay, startMs: ev.startMs, startDate: ev.startDate, messageId };
}

function handleAnalysis(email: EmailMessage, a: EmailAnalysis, ctx: Ctx): void {
  const { log, settings, dryRun } = ctx;
  log.info(`   ↳ [${a.category}] ${a.gist}${a.needsAction ? `  ⚑ ACTION: ${a.action}` : ''}`);

  // Safety net: a shortlist/schedule that doesn't mention you never auto-adds events.
  const readerNotInList = readerNotInPeopleList(email.subject, `${email.plain}\n${email.html}`, settings.readerNames);

  a.events.forEach((ev, idx) => {
    const decision = decideEvent(ev, settings, {
      nowMs: Date.now(),
      emailHasCalendarInvite: email.hasCalendarInvite,
      maxDaysAhead: CONFIG.events.maxDaysAhead,
      readerNotInList,
    });
    const label = `"${ev.title}" ${describeWhen(ev)} [${ev.category}]${ev.meetingLink ? ' +link' : ''}`;

    if (decision.action === 'ignore') {
      log.info(`      event ${label} → IGNORE (${decision.reason})`);
      log.count('events_ignored');
      return;
    }

    // Duplicate check (reads the calendar; also fine in dry run).
    const key = keyOf(ev, email.id);
    const existing = ctx.calendarId ? findPossibleDuplicates(ctx.calendarId, ev, email.id) : [];
    const dup = findDuplicate(key, [...existing, ...ctx.createdThisRun], CONFIG.events.duplicateWindowMinutes);
    if (dup) {
      log.info(`      event ${label} → DUPLICATE of "${dup.title}", skipped`);
      log.count('events_duplicate');
      return;
    }

    const verb = decision.action === 'create' ? 'CREATE' : 'SUGGEST';
    if (dryRun) {
      log.info(`      event ${label} → WOULD ${verb} (${decision.reason})`);
      log.count(`events_would_${decision.action}`);
      ctx.createdThisRun.push(key);
      return;
    }

    const link = gmailLink(email.threadId);
    if (decision.action === 'create') {
      const created = createEvent(ctx.calendarId!, ev, {
        messageId: email.id,
        threadId: email.threadId,
        emailLink: link,
        from: email.from,
        subject: email.subject,
        reminderMinutes: settings.reminderMinutes,
      });
      ctx.createdThisRun.push(key);
      log.info(`      event ${label} → CREATED (${decision.reason}) ${created.htmlLink}`);
      log.count('events_created');
    } else {
      const added = saveSuggestion({
        id: `${email.id}-${idx}`,
        title: ev.title,
        when: describeWhen(ev),
        confidence: ev.confidence,
        subject: email.subject,
        link,
        messageId: email.id,
        threadId: email.threadId,
        event: ev,
      });
      log.info(`      event ${label} → ${added ? 'SUGGESTED' : 'already suggested'} (${decision.reason})`);
      if (added) log.count('events_suggested');
    }
  });
}
