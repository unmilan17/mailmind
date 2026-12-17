/**
 * @mailmind/shared: the contract between the backend (Apps Script Web App)
 * and its clients (PWA, desktop widget). Types and constants only, so it is
 * safe to bundle anywhere.
 *
 * HOW CLIENTS CALL THE API
 *   POST <Web App URL>  (the …/exec URL from the Apps Script deployment)
 *   Body: JSON.stringify(ApiRequest), sent with header
 *         Content-Type: text/plain;charset=utf-8
 *   (text/plain, not application/json: it avoids a CORS preflight, which
 *   Apps Script can't answer.) Follow redirects: Apps Script answers 302 → GET.
 *   The response body is always JSON ApiResponse, with HTTP 200 even on errors;
 *   check `ok`.
 */

// ---------------------------------------------------------------- categories

export const EMAIL_CATEGORIES = ['Work', 'Finance', 'Personal', 'Shopping/Orders', 'Other'] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];
/** Emails MailMind skipped (newsletters, blocklist, …) are grouped under this. */
export const SKIPPED_CATEGORY = 'Skipped';
export type SummaryCategory = EmailCategory | typeof SKIPPED_CATEGORY;

export const EVENT_CATEGORIES = [
  'meeting', 'interview', 'deadline', 'appointment', 'flight', 'travel',
  'bill_due', 'exam', 'class', 'event', 'other',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** Gmail's built-in inbox tabs, as they appear in a message's labelIds. */
export type GmailCategory = 'CATEGORY_PROMOTIONS' | 'CATEGORY_SOCIAL' | 'CATEGORY_UPDATES' | 'CATEGORY_FORUMS';

// ------------------------------------------------------------------ settings

/** User preferences, editable from the app's Settings screen. */
export interface UserSettings {
  /** When true, nothing is written: no labels, no calendar events. Logs only. */
  dryRun: boolean;
  /** Senders that are never processed. Full address ("a@b.com") or domain ("b.com" / "@b.com"). */
  senderBlocklist: string[];
  /** Senders that are always processed, even if they look like newsletters. Same format. */
  senderAllowlist: string[];
  /** Gmail tabs to skip entirely. */
  skipCategories: GmailCategory[];
  /** Skip mail that has a List-Unsubscribe header (newsletters, marketing). */
  skipNewsletters: boolean;
  /** Subject words that stop the newsletter rule (transactional mail often has List-Unsubscribe too). */
  newsletterRescueKeywords: string[];
  /** Events at or above this confidence are added to the calendar automatically. */
  autoAddConfidence: number;
  /** Events between this and autoAddConfidence go to the "Suggested" list. */
  suggestConfidence: number;
  /** Event reminders, in minutes before start. 1440 = 1 day. */
  reminderMinutes: number[];
  /** Don't add events from emails that carry a calendar invite (already on your calendar). */
  skipCalendarInvites: boolean;
  /** Your name(s) / roll number as they appear in emails (shortlists, schedules). */
  readerNames: string[];
  /** Confidence cap for events you aren't personally booked/registered/required for. */
  uncommittedMaxConfidence: number;
  /** Addresses that auto-forward to this mailbox (e.g. a college account); their mail gets the forwardedLabel. */
  forwardedFrom: string[];
  /** Gmail label for forwarded mail, so it can be found or deleted in one go. */
  forwardedLabel: string;
}

/** Settings the app may change through `saveSettings` (dryRun is controlled by goLive/pause). */
export const EDITABLE_SETTINGS = [
  'senderBlocklist', 'senderAllowlist', 'skipCategories', 'skipNewsletters', 'newsletterRescueKeywords',
  'autoAddConfidence', 'suggestConfidence', 'reminderMinutes', 'skipCalendarInvites', 'readerNames',
  'uncommittedMaxConfidence', 'forwardedFrom', 'forwardedLabel',
] as const;
export type EditableSettingKey = (typeof EDITABLE_SETTINGS)[number];

// ------------------------------------------------------------------- data

/** One email as a single summary line. Never contains the email body. */
export interface EmailLine {
  id: string;
  threadId: string;
  receivedIso: string;
  /** Sender display name (or address). */
  from: string;
  fromEmail: string;
  subject: string;
  /** One-line AI gist (for skipped mail: why it was skipped). */
  gist: string;
  category: SummaryCategory;
  needsAction: boolean;
  action: string;
  /** Opens the email in Gmail (right account). */
  link: string;
  /** A Gmail search that finds this email (the Gmail app can't open one by id). */
  gmailQuery: string;
}

export interface CategoryGroup {
  category: SummaryCategory;
  count: number;
  emails: EmailLine[];
}

export interface Summary {
  range: { fromIso: string; toIso: string; label: string };
  generatedIso: string;
  totals: { emails: number; analysed: number; skipped: number; needsAction: number };
  /** 2-3 sentence AI overview ("" if unavailable). */
  overview: string;
  /** "Needs action" section: replies needed, deadlines, payments. */
  needsAction: EmailLine[];
  /** Work, Finance, Personal, Shopping/Orders, Other, then Skipped. Empty groups omitted. */
  groups: CategoryGroup[];
  /** Mail before this time hasn't been processed by MailMind. */
  dataSinceIso: string;
}

export interface CalendarEventDto {
  id: string;
  title: string;
  /** All-day: "YYYY-MM-DD". Timed: ISO date-time with offset. */
  startIso: string;
  /** All-day: the LAST day, inclusive ("YYYY-MM-DD"). Timed: ISO date-time. */
  endIso: string;
  allDay: boolean;
  location: string;
  meetingLink: string;
  category: string;
  /** Opens the source email in Gmail ("" if unknown). */
  emailLink: string;
  /** A Gmail search that finds the source email ("" if unknown). */
  emailQuery: string;
  /** Opens the event in Google Calendar. */
  calendarLink: string;
}

export interface SuggestionDto {
  id: string;
  title: string;
  /** Human-readable time, e.g. "Wed 2026-12-16 11:00–12:00 IST". */
  when: string;
  startIso: string;
  endIso: string;
  allDay: boolean;
  location: string;
  meetingLink: string;
  category: string;
  confidence: number;
  summary: string;
  subject: string;
  /** Sender of the source email ("" if unknown). */
  from: string;
  emailLink: string;
  createdAt: string;
}

/** Changes the user can make before approving a suggestion. */
export interface EventEdits {
  title?: string;
  /** "YYYY-MM-DD" for all-day, or ISO date-time with offset. */
  startIso?: string;
  endIso?: string;
  allDay?: boolean;
  location?: string;
}

export interface JobStatus {
  job: string;
  ok: boolean;
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  counts: Record<string, number>;
  hasMore: boolean;
  errors: string[];
  note: string;
}

export interface StatusDto {
  mailbox: string;
  /** Scheduled processing is on and real writes are enabled. */
  live: boolean;
  dryRun: boolean;
  aiModel: string;
  dataSinceIso: string;
  triggers: string[];
  jobs: Record<string, JobStatus>;
}

export interface TodayDto {
  /** This morning's digest (with the AI overview), or null before the first one. */
  digest: Summary | null;
  /** Live last-24-hours summary without an overview: includes mail since the digest. */
  recent: Summary;
  upcoming: CalendarEventDto[];
  suggestionsCount: number;
  unreadImportant: number;
  generatedIso: string;
}

export interface WidgetDto {
  next: CalendarEventDto[];
  needsAction: EmailLine[];
  unreadImportant: number;
  suggestionsCount: number;
  lastRunOk: boolean;
  generatedIso: string;
}

// ------------------------------------------------------------------ requests

export type SummaryRange =
  | { kind: 'today' }
  | { kind: 'last24h' }
  | { kind: 'last7d' }
  | { kind: 'last30d' }
  /** Dates "YYYY-MM-DD" (whole days, IST, `to` inclusive) or ISO date-times. Max 31 days. */
  | { kind: 'custom'; from: string; to: string };

export type ApiAction =
  | { action: 'status' }
  | { action: 'today' }
  | { action: 'widget' }
  | { action: 'summary'; range: SummaryRange; refresh?: boolean }
  | { action: 'events'; days?: number }
  | { action: 'suggestions' }
  | { action: 'approve'; id: string; edits?: EventEdits }
  | { action: 'reject'; id: string }
  | { action: 'getSettings' }
  | { action: 'saveSettings'; patch: Partial<Pick<UserSettings, EditableSettingKey>> };

export type ApiRequest = ApiAction & { token: string };

export interface ApiResults {
  status: StatusDto;
  today: TodayDto;
  widget: WidgetDto;
  summary: Summary;
  events: CalendarEventDto[];
  suggestions: SuggestionDto[];
  approve: { status: 'created' | 'duplicate'; calendarEventId: string };
  reject: { rejected: string };
  getSettings: UserSettings;
  saveSettings: UserSettings;
}

export type ApiErrorCode = 'unauthorized' | 'bad_request' | 'not_found' | 'server_error';

export type ApiResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: ApiErrorCode };
