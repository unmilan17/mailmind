/**
 * Building summaries from stored per-email gists. Pure: unit-tested in Node.
 *
 * The grouped list needs no AI at all: every email already has a one-line
 * gist from when it was processed. The AI is only asked for an optional
 * 2-3 sentence overview, which is cached by content.
 */
import {
  EMAIL_CATEGORIES,
  SKIPPED_CATEGORY,
  type CategoryGroup,
  type EmailLine,
  type Summary,
  type SummaryCategory,
  type SummaryRange,
} from '@mailmind/shared';
import { addDays, istDate, istDayStartMs, parseIsoDate } from './dates';
import { BadRequestError } from './errors';
import { gmailSearchQuery } from './links';

/** A row of the "emails" tab. */
export interface StoredEmail {
  messageId: string;
  threadId: string;
  receivedMs: number;
  fromEmail: string;
  fromName: string;
  subject: string;
  category: SummaryCategory;
  needsAction: boolean;
  action: string;
  gist: string;
  eventCount: number;
  link: string;
}

export interface ResolvedRange {
  fromMs: number;
  toMs: number;
  label: string;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Turns a SummaryRange into concrete instants. Throws BadRequestError on bad input. */
export function resolveRange(range: SummaryRange | undefined, nowMs: number, maxCustomDays = 31): ResolvedRange {
  switch (range && range.kind) {
    case 'today':
      return { fromMs: istDayStartMs(istDate(nowMs)), toMs: nowMs, label: 'Today' };
    case 'last24h':
      return { fromMs: nowMs - DAY, toMs: nowMs, label: 'Last 24 hours' };
    case 'last7d':
      return { fromMs: nowMs - 7 * DAY, toMs: nowMs, label: 'Last 7 days' };
    case 'last30d':
      return { fromMs: nowMs - 30 * DAY, toMs: nowMs, label: 'Last 30 days' };
    case 'custom': {
      const r = range as { from?: unknown; to?: unknown };
      const from = parseIsoDate(String(r.from ?? ''));
      const to = parseIsoDate(String(r.to ?? ''));
      if (!from || !to) throw new BadRequestError('custom range needs "from" and "to" as YYYY-MM-DD or ISO date-times');
      const fromMs = from.kind === 'date' ? istDayStartMs(from.date) : from.ms;
      // A date-only "to" includes that whole day.
      const toMs = to.kind === 'date' ? istDayStartMs(addDays(to.date, 1)) : to.ms;
      if (toMs <= fromMs) throw new BadRequestError('"to" must be after "from"');
      if (toMs - fromMs > maxCustomDays * DAY) throw new BadRequestError(`custom range is limited to ${maxCustomDays} days`);
      const label = `${istDate(fromMs)} → ${istDate(toMs - 1)}`;
      return { fromMs, toMs, label };
    }
    default:
      throw new BadRequestError('range.kind must be today, last24h, last7d, last30d or custom');
  }
}

export function toEmailLine(e: StoredEmail): EmailLine {
  return {
    id: e.messageId,
    threadId: e.threadId,
    receivedIso: new Date(e.receivedMs).toISOString(),
    from: e.fromName || e.fromEmail,
    fromEmail: e.fromEmail,
    subject: e.subject,
    gist: e.gist || e.subject,
    category: e.category,
    needsAction: e.needsAction,
    action: e.action,
    link: e.link,
    gmailQuery: gmailSearchQuery(e.fromEmail, e.subject),
  };
}

/**
 * Groups stored emails into the summary format:
 * "Needs action" first, then Work, Finance, Personal, Shopping/Orders, Other, Skipped.
 */
export function buildSummary(
  emails: StoredEmail[],
  range: ResolvedRange,
  nowMs: number,
  dataSinceMs: number,
  overview = '',
): Summary {
  const inRange = emails
    .filter((e) => e.receivedMs >= range.fromMs && e.receivedMs < range.toMs)
    .sort((a, b) => b.receivedMs - a.receivedMs);

  const lines = inRange.map(toEmailLine);
  const analysed = lines.filter((l) => l.category !== SKIPPED_CATEGORY);
  const needsAction = analysed.filter((l) => l.needsAction);

  const order: SummaryCategory[] = [...EMAIL_CATEGORIES, SKIPPED_CATEGORY];
  const groups: CategoryGroup[] = order
    .map((category) => {
      const list = lines.filter((l) => (order.includes(l.category) ? l.category : 'Other') === category);
      return { category, count: list.length, emails: list };
    })
    .filter((g) => g.count > 0);

  return {
    range: { fromIso: new Date(range.fromMs).toISOString(), toIso: new Date(range.toMs).toISOString(), label: range.label },
    generatedIso: new Date(nowMs).toISOString(),
    totals: {
      emails: lines.length,
      analysed: analysed.length,
      skipped: lines.length - analysed.length,
      needsAction: needsAction.length,
    },
    overview,
    needsAction,
    groups,
    dataSinceIso: new Date(dataSinceMs).toISOString(),
  };
}

/**
 * The text the AI turns into an overview. Needs-action lines come first so
 * they survive the line limit. Its hash is the cache key: same emails → same
 * overview, no new AI call.
 */
export function buildOverviewInput(summary: Summary, maxLines = 150): string {
  const fmt = (l: EmailLine) =>
    `[${l.category}] ${l.from}: ${l.gist}${l.needsAction && l.action ? ` (ACTION: ${l.action})` : ''}`;
  const actionIds = new Set(summary.needsAction.map((l) => l.id));
  const rest = summary.groups
    .filter((g) => g.category !== SKIPPED_CATEGORY)
    .flatMap((g) => g.emails)
    .filter((l) => !actionIds.has(l.id));
  return [...summary.needsAction, ...rest].slice(0, maxLines).map(fmt).join('\n');
}

export const OVERVIEW_SYSTEM_PROMPT = `You write a short email briefing for a student in India.
Given one line per email (category, sender, gist, and any required action), write 2-3 plain sentences:
first what needs action soonest (deadlines, payments, interviews, replies), then anything else notable.
Be concrete (names, dates, amounts). No greetings, no lists, no markdown. Max 60 words.
The first line gives the current time. Anything whose time has already passed (a lecture this morning,
a meeting that is over) is not "upcoming": leave it out or say it happened.`;

export const OVERVIEW_SCHEMA = {
  type: 'object',
  properties: { overview: { type: 'string' } },
  required: ['overview'],
} as const;
