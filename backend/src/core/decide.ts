/**
 * What to do with each extracted event: add it, suggest it, or ignore it.
 * Pure: unit-tested in Node.
 */
import type { Settings } from '../config';
import type { ExtractedEvent } from './types';

export type EventAction = 'create' | 'suggest' | 'ignore';

export interface EventDecision {
  action: EventAction;
  reason: string;
}

export interface DecideContext {
  nowMs: number;
  emailHasCalendarInvite: boolean;
  maxDaysAhead: number;
  /** The email is a list of people (shortlist, schedule) and the reader isn't in it. */
  readerNotInList?: boolean;
}

const PEOPLE_LIST_RE =
  /short-?list|selected (candidates|students)|list of (selected|shortlisted|candidates|students)|final list|interview (schedule|slots?)|seating (plan|arrangement)|eligible (candidates|students)|qualified (candidates|students)/i;

/**
 * Safety net on top of the AI: if an email looks like a list of people
 * (shortlist, interview schedule, …) and none of the reader's names / roll
 * number appear anywhere in it, the reader is probably not on it. (If the list
 * is a PDF attachment we can't read it either, so we stay on the safe side.)
 * Only active once readerNames are set.
 */
export function readerNotInPeopleList(subject: string, body: string, readerNames: string[]): boolean {
  const names = readerNames.map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 3);
  if (!names.length || !PEOPLE_LIST_RE.test(`${subject}\n${body}`)) return false;
  const hay = `${subject}\n${body}`.toLowerCase();
  return !names.some((n) => hay.includes(n));
}

/**
 * Confidence actually used for the decision: the AI's number, capped when the
 * reader isn't personally committed (open talks, "apply if interested", …).
 */
export function effectiveConfidence(ev: ExtractedEvent, settings: Settings, readerNotInList = false): number {
  const committed = ev.committed && !readerNotInList;
  return committed ? ev.confidence : Math.min(ev.confidence, settings.uncommittedMaxConfidence);
}

export function decideEvent(ev: ExtractedEvent, settings: Settings, ctx: DecideContext): EventDecision {
  if (ev.endMs <= ctx.nowMs) return { action: 'ignore', reason: 'already over' };
  if (ev.startMs > ctx.nowMs + ctx.maxDaysAhead * 86_400_000) {
    return { action: 'ignore', reason: `more than ${ctx.maxDaysAhead} days ahead (likely a wrong date)` };
  }
  if (ctx.emailHasCalendarInvite && settings.skipCalendarInvites) {
    return { action: 'ignore', reason: 'email has a calendar invite (already on your Google Calendar)' };
  }
  const conf = effectiveConfidence(ev, settings, ctx.readerNotInList);
  const pct = Math.round(conf * 100);
  const why = ctx.readerNotInList
    ? `confidence ${pct}%, your name/roll no. is not in this list`
    : ev.committed
      ? `confidence ${pct}%`
      : `confidence ${pct}%, not personally committed`;
  if (conf >= settings.autoAddConfidence) return { action: 'create', reason: why };
  if (conf >= settings.suggestConfidence) return { action: 'suggest', reason: why };
  return { action: 'ignore', reason: `low ${why}` };
}
