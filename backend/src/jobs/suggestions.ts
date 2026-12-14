/**
 * Suggested events: list, approve (optionally edited first), reject.
 * Used by the Web App API (the phone app's "Suggested" screen).
 */
import type { EventEdits, SuggestionDto } from '@mailmind/shared';
import { CONFIG } from '../config';
import { addDays, istIso } from '../core/dates';
import { findDuplicate } from '../core/dedupe';
import { BadRequestError, NotFoundError } from '../core/errors';
import { validateEvent } from '../core/extraction';
import type { ExtractedEvent } from '../core/types';
import { createEvent, ensureCalendarId, findPossibleDuplicates } from '../gas/calendar';
import { getSettings } from '../gas/props';
import { listEmailRecords, listSuggestions, markSuggestion, type Suggestion } from '../gas/store';

function startIsoOf(ev: ExtractedEvent): string {
  return ev.allDay ? ev.startDate : istIso(ev.startMs);
}
function endIsoOf(ev: ExtractedEvent): string {
  return ev.allDay ? addDays(ev.endDateExclusive, -1) : istIso(ev.endMs);
}

export function toSuggestionDto(s: Suggestion, from = ''): SuggestionDto {
  return {
    id: s.id,
    title: s.title,
    when: s.when,
    startIso: startIsoOf(s.event),
    endIso: endIsoOf(s.event),
    allDay: s.event.allDay,
    location: s.event.location,
    meetingLink: s.event.meetingLink,
    category: s.event.category,
    confidence: s.confidence,
    summary: s.event.sourceSummary,
    subject: s.subject,
    from,
    emailLink: s.link,
    createdAt: s.createdAt,
  };
}

export function listPendingSuggestions(): SuggestionDto[] {
  const pending = listSuggestions('pending').filter((s) => s.event.endMs > Date.now()); // hide ones that are already over
  if (!pending.length) return [];
  // Sender names come from the stored email rows (one read of the sheet).
  const senders = new Map(listEmailRecords(0, Date.now() + 1).map((e) => [e.messageId, e.fromName || e.fromEmail]));
  return pending.map((s) => toSuggestionDto(s, senders.get(s.messageId) || ''));
}

/** Applies the user's edits through the same validation the AI output gets. */
function applyEdits(base: ExtractedEvent, edits: EventEdits): ExtractedEvent {
  const v = validateEvent({
    is_event: true,
    title: edits.title ?? base.title,
    all_day: edits.allDay ?? base.allDay,
    start_iso: edits.startIso ?? startIsoOf(base),
    end_iso: edits.endIso ?? endIsoOf(base),
    location: edits.location ?? base.location,
    meeting_link: base.meetingLink,
    confidence: 1,
    committed: true,
    category: base.category,
    source_summary: base.sourceSummary,
  });
  if (typeof v === 'string') throw new BadRequestError(`Invalid edit: ${v}`);
  return v;
}

export interface ApproveResult {
  status: 'created' | 'duplicate';
  calendarEventId: string;
}

/** Creates the event for a pending suggestion. `edits` lets the app change it first. */
export function approveSuggestion(id: string, edits: EventEdits = {}): ApproveResult {
  const s = listSuggestions('pending').find((x) => x.id === id);
  if (!s) throw new NotFoundError(`No pending suggestion with id ${id}`);
  const ev = applyEdits(s.event, edits);

  const calendarId = ensureCalendarId();
  const dup = findDuplicate(
    { title: ev.title, allDay: ev.allDay, startMs: ev.startMs, startDate: ev.startDate, messageId: s.messageId },
    findPossibleDuplicates(calendarId, ev, s.messageId),
    CONFIG.events.duplicateWindowMinutes,
  );
  if (dup) {
    markSuggestion(id, 'approved', '');
    return { status: 'duplicate', calendarEventId: '' };
  }
  const created = createEvent(calendarId, ev, {
    messageId: s.messageId,
    threadId: s.threadId,
    emailLink: s.link,
    from: '',
    subject: s.subject,
    reminderMinutes: getSettings().reminderMinutes,
  });
  markSuggestion(id, 'approved', created.id);
  return { status: 'created', calendarEventId: created.id };
}

export function rejectSuggestion(id: string): void {
  const s = listSuggestions('pending').find((x) => x.id === id);
  if (!s) throw new NotFoundError(`No pending suggestion with id ${id}`);
  markSuggestion(id, 'rejected');
}
