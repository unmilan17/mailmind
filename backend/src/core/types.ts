/** Shared backend types. */

/** One Gmail message, already decoded into the fields MailMind cares about. */
export interface EmailMessage {
  id: string;
  threadId: string;
  /** When Gmail received it (ms since epoch). */
  receivedAtMs: number;
  /** Raw From header, e.g. `Asha Rao <asha@example.com>`. */
  from: string;
  fromName: string;
  /** Lower-cased sender address. */
  fromEmail: string;
  subject: string;
  snippet: string;
  labelIds: string[];
  headers: {
    listUnsubscribe: string;
    listId: string;
    precedence: string;
    messageId: string;
    /** Every Delivered-To header (forwarded mail keeps the original recipient's). */
    deliveredTo: string[];
    /** Set by Gmail auto-forwarding: "<original address> <this address>". */
    xForwardedFor: string;
  };
  /** text/plain body (may be empty). */
  plain: string;
  /** text/html body (may be empty). */
  html: string;
  /** True if the email carries a calendar invite (.ics / text/calendar). */
  hasCalendarInvite: boolean;
}

export { EMAIL_CATEGORIES, EVENT_CATEGORIES } from '@mailmind/shared';
export type { EmailCategory, EventCategory } from '@mailmind/shared';
import type { EmailCategory, EventCategory } from '@mailmind/shared';

/** An event the AI found, after validation (times are real instants). */
export interface ExtractedEvent {
  title: string;
  allDay: boolean;
  /** Timed events: start/end instants (ms). All-day: start of first day / end of last day in IST. */
  startMs: number;
  endMs: number;
  /** All-day only: first day and the day AFTER the last day ("YYYY-MM-DD", end exclusive like Google Calendar). */
  startDate: string;
  endDateExclusive: string;
  location: string;
  meetingLink: string;
  confidence: number;
  /** AI's yes/no: is the reader actually booked / registered / required to be there? */
  committed: boolean;
  category: EventCategory;
  sourceSummary: string;
}

/** What the AI says about one email (validated). */
export interface EmailAnalysis {
  emailId: string;
  /** One line: who wants what. */
  gist: string;
  category: EmailCategory;
  needsAction: boolean;
  /** What you need to do (empty if nothing). */
  action: string;
  events: ExtractedEvent[];
}

/** Why an email was skipped (null decision = process it). */
export interface SkipReason {
  code: 'blocklist' | 'category' | 'newsletter';
  detail: string;
}

/** Stored after every job run; shown in the app's Settings screen. Same shape as the API's JobStatus. */
export type RunStatus = JobStatus;
import type { JobStatus } from '@mailmind/shared';

