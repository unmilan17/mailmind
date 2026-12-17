/**
 * Google Calendar through the Calendar advanced service. MailMind only ever
 * writes to its own "MailMind" calendar, so everything is easy to review or
 * delete (deleting that calendar removes every MailMind event at once).
 */
import { CONFIG } from '../config';
import type { CalendarEventDto } from '@mailmind/shared';
import { addDays, istIso } from '../core/dates';
import { sourceQuery } from '../core/links';
import type { EventKey } from '../core/dedupe';
import type { ExtractedEvent } from '../core/types';
import { PROP, getProp, setProp } from './props';

function api(): GoogleAppsScript.Calendar {
  if (typeof Calendar === 'undefined' || !Calendar || !Calendar.Events) {
    throw new Error('Calendar advanced service is not enabled. Re-push appsscript.json (npm run push).');
  }
  return Calendar;
}

/** Id of the MailMind calendar, or null if it doesn't exist yet. Never creates. */
export function findCalendarId(): string | null {
  const stored = getProp(PROP.CALENDAR_ID);
  if (stored) {
    try {
      api().Calendars!.get(stored);
      return stored;
    } catch {
      // Deleted by the user: fall through and search / recreate.
    }
  }
  const items = api().CalendarList!.list({ maxResults: 250 }).items || [];
  const found = items.find((c) => c.summary === CONFIG.events.calendarName && c.accessRole === 'owner');
  if (found && found.id) {
    setProp(PROP.CALENDAR_ID, found.id);
    return found.id;
  }
  return null;
}

/** Id of the MailMind calendar, creating it if needed. */
export function ensureCalendarId(): string {
  const existing = findCalendarId();
  if (existing) return existing;
  const cal = api().Calendars!.insert({
    summary: CONFIG.events.calendarName,
    timeZone: CONFIG.timezone,
    description: 'Events added automatically by MailMind from your email. Safe to delete.',
  });
  setProp(PROP.CALENDAR_ID, cal.id!);
  return cal.id!;
}

function toKey(e: GoogleAppsScript.Calendar.Schema.Event): EventKey {
  const allDay = !!(e.start && e.start.date);
  return {
    title: e.summary || '',
    allDay,
    startMs: allDay ? 0 : Date.parse((e.start && e.start.dateTime) || '') || 0,
    startDate: allDay ? e.start!.date! : '',
    messageId: (e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.mmMessageId) || '',
  };
}

/** Events that could duplicate `ev`: same source email, or overlapping its start. */
export function findPossibleDuplicates(calendarId: string, ev: ExtractedEvent, messageId: string): EventKey[] {
  const pad = (CONFIG.events.duplicateWindowMinutes + 1) * 60_000;
  const byTime =
    api().Events!.list(calendarId, {
      timeMin: new Date(ev.startMs - pad).toISOString(),
      timeMax: new Date(ev.allDay ? ev.endMs : ev.startMs + pad).toISOString(),
      singleEvents: true,
      maxResults: 100,
    }).items || [];
  const byMessage =
    api().Events!.list(calendarId, {
      privateExtendedProperty: `mmMessageId=${messageId}`,
      maxResults: 50,
    }).items || [];
  return [...byTime, ...byMessage].map(toKey);
}

export interface EventSourceInfo {
  messageId: string;
  threadId: string;
  emailLink: string;
  from: string;
  subject: string;
  reminderMinutes: number[];
}

export function buildDescription(ev: ExtractedEvent, src: EventSourceInfo): string {
  return [
    ev.sourceSummary,
    ev.meetingLink ? `\nJoin: ${ev.meetingLink}` : '',
    src.from ? `\nFrom: ${src.from}` : '',
    `Subject: ${src.subject}`,
    `Open email: ${src.emailLink}`,
    `\nAdded by MailMind (confidence ${Math.round(ev.confidence * 100)}%, ${ev.category}).`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Creates the event and returns its id and link. */
export function createEvent(calendarId: string, ev: ExtractedEvent, src: EventSourceInfo): { id: string; htmlLink: string } {
  const when = ev.allDay
    ? { start: { date: ev.startDate }, end: { date: ev.endDateExclusive } }
    : {
        start: { dateTime: istIso(ev.startMs), timeZone: CONFIG.timezone },
        end: { dateTime: istIso(ev.endMs), timeZone: CONFIG.timezone },
      };
  const created = api().Events!.insert(
    {
      summary: ev.title,
      location: ev.location || ev.meetingLink || undefined,
      description: buildDescription(ev, src),
      ...when,
      reminders: {
        useDefault: false,
        overrides: src.reminderMinutes.map((minutes) => ({ method: 'popup', minutes })),
      },
      source: { title: 'Open email in Gmail', url: src.emailLink },
      extendedProperties: {
        private: {
          mmMessageId: src.messageId,
          mmThreadId: src.threadId,
          mmCategory: ev.category,
          mmMeetingLink: ev.meetingLink,
          mmConfidence: String(ev.confidence),
        },
      },
    },
    calendarId,
  );
  return { id: created.id || '', htmlLink: created.htmlLink || '' };
}

/** Upcoming MailMind events between now and `days` days ahead, soonest first. */
export function listUpcomingEvents(days: number, max = 50): CalendarEventDto[] {
  const calendarId = findCalendarId();
  if (!calendarId) return [];
  const now = Date.now();
  const items =
    api().Events!.list(calendarId, {
      timeMin: new Date(now).toISOString(),
      timeMax: new Date(now + days * 86_400_000).toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: max,
    }).items || [];
  return items.map(toDto);
}

function toDto(e: GoogleAppsScript.Calendar.Schema.Event): CalendarEventDto {
  const priv = (e.extendedProperties && e.extendedProperties.private) || {};
  const allDay = !!(e.start && e.start.date);
  const meeting = priv.mmMeetingLink || (/Join: (https?:\/\/\S+)/.exec(e.description || '') || [])[1] || '';
  return {
    id: e.id || '',
    title: e.summary || '(no title)',
    startIso: allDay ? e.start!.date! : (e.start && e.start.dateTime) || '',
    // Calendar's all-day end date is exclusive; the API uses the last day (inclusive).
    endIso: allDay ? (e.end && e.end.date ? addDays(e.end.date, -1) : e.start!.date!) : (e.end && e.end.dateTime) || '',
    allDay,
    // Older events stored the meeting link as the location; don't show it twice.
    location: e.location && e.location !== meeting ? e.location : '',
    meetingLink: meeting,
    category: priv.mmCategory || '',
    emailLink: (e.source && e.source.url) || '',
    emailQuery: sourceQuery(e.description || ''),
    calendarLink: e.htmlLink || '',
  };
}

