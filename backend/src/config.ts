/**
 * MailMind configuration: every tunable value lives here.
 *
 * Two kinds of values:
 *  - CONFIG: technical/internal values. Change them here and re-push (`npm run push`).
 *  - DEFAULT_SETTINGS: user-facing preferences. These are the defaults; the app's
 *    Settings screen (Phase 4) can override them at runtime without a re-push.
 *    Overrides are stored as JSON in the Script Property `MM_SETTINGS`.
 */

import type { UserSettings } from '@mailmind/shared';

export type { GmailCategory } from '@mailmind/shared';

export const CONFIG = {
  /** All dates are interpreted and displayed in this timezone. */
  timezone: 'Asia/Kolkata',

  labels: {
    /** Parent label (only used so the processed label is nested nicely in Gmail). */
    root: 'MailMind',
    /** Applied to every message MailMind has handled (processed OR skipped). Used for dedupe. */
    processed: 'MailMind/Processed',
  },

  gmail: {
    /**
     * Extra Gmail search terms used for every scan. Category and label exclusions
     * are added automatically from settings, so don't put them here.
     */
    baseQuery: '-in:sent -in:drafts -in:chats',
    /** On the very first run, look back this far (so we don't process your whole history). */
    initialLookbackHours: 24,
    /** Max messages handled in one run. More are picked up by the next run. */
    maxMessagesPerRun: 30,
    /** How many recent inbox emails `previewRecentEmails` shows. */
    previewCount: 20,
    /** Ignore HTML bodies larger than this (chars) before cleaning, to protect run time. */
    maxHtmlChars: 200_000,
  },

  cleaning: {
    /** Each email is cut to about this many characters before being sent to the AI. */
    maxCharsPerEmail: 2000,
    /** URLs longer than this are shortened to just their domain (meeting links are kept). */
    maxUrlLength: 60,
  },

  runtime: {
    /** Apps Script kills a run at 6 minutes; we stop starting new work after this. */
    maxRunMs: 4.5 * 60 * 1000,
    /** How long a run waits for a previous run to finish before giving up. */
    lockWaitMs: 5000,
    /** Max error messages kept in the stored "last run status". */
    maxStoredErrors: 10,
  },

  triggers: {
    /** How often the mail-processing trigger runs (installed in Phase 2). */
    processEveryMinutes: 15,
    /** Hour (in `timezone`) the daily digest is generated (Phase 3). */
    digestHour: 8,
  },

  ai: {
    /**
     * Which provider gas/llm.ts uses. To switch: change this, store that
     * provider's key in Script Properties (see `keyProperty`), and re-push.
     */
    provider: 'gemini' as AiProvider,
    providers: {
      gemini: {
        // Free tier, stable (checked against aistudio.google.com/docs on 2026-12-09).
        model: 'gemini-3.5-flash-lite',
        // Tried when the main model is overloaded (503) or out of free quota (429).
        // Also free, stable and supports thinking_level 'minimal' (checked 2026-12-14).
        fallbackModels: ['gemini-3.1-flash-lite'] as string[],
        // Google's Interactions API (generateContent is now "legacy").
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/interactions',
        apiRevision: '2026-05-20',
        // "minimal" = near-off thinking: fastest and cheapest, enough for extraction.
        thinkingLevel: 'minimal',
        keyProperty: 'GEMINI_API_KEY',
      },
      groq: {
        // Not tested yet: check console.groq.com/docs/models for a current model before switching.
        model: 'llama-3.3-70b-versatile',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiRevision: '',
        thinkingLevel: '',
        keyProperty: 'GROQ_API_KEY',
      },
    },
    /** Emails analysed per AI call (fewer calls = less free-tier quota used). */
    emailsPerCall: 8,
    /** Upper bound on the AI's reply length (thinking tokens count too). */
    maxOutputTokens: 6000,
    /** Retries on 429 (rate limit) / 5xx, with exponential backoff starting at this delay. */
    // Per model; with the fallback model that is up to 6 tries per batch.
    maxRetries: 2,
    backoffBaseMs: 2000,
  },

  events: {
    /** Name of the separate calendar MailMind writes to (created if missing). */
    calendarName: 'MailMind',
    /** Length of a timed event when the email gives no end time. */
    defaultDurationMinutes: 60,
    /** Events starting further ahead than this are treated as mistakes and ignored. */
    maxDaysAhead: 730,
    /** Two events within this many minutes with similar titles count as duplicates. */
    duplicateWindowMinutes: 1,
  },

  store: {
    /** Name of the Google Sheet (in your Drive) holding per-email gists and suggestions. */
    spreadsheetName: 'MailMind Data',
    /** Email rows older than this are deleted by the daily digest job. */
    retentionDays: 90,
    /** Cached summaries kept (oldest removed first). */
    maxCacheRows: 200,
  },

  summary: {
    /** Longest custom summary window. */
    maxCustomDays: 31,
    /** Ask the AI for a 2-3 sentence overview on top of the grouped list. */
    aiOverview: true,
    /** Max email lines sent to the AI for the overview. */
    overviewMaxLines: 150,
    /** "Needs action" items shown on the desktop widget (from the last N days). */
    widgetActionDays: 3,
    widgetMaxActions: 5,
    /** Upcoming events shown on the Today screen / widget. */
    todayEventDays: 7,
    widgetEvents: 3,
  },

  api: {
    /** Script Property holding the secret token the apps must send. */
    tokenProperty: 'MM_API_TOKEN',
    /** Max days the "events" endpoint returns. */
    maxEventDays: 60,
  },
} as const;

export type AiProvider = 'gemini' | 'groq';

/** User preferences. Defined in @mailmind/shared so the app's Settings screen uses the same type. */
export type Settings = UserSettings;

export const DEFAULT_SETTINGS: Settings = {
  dryRun: true,
  senderBlocklist: [],
  senderAllowlist: [],
  skipCategories: ['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL'],
  skipNewsletters: true,
  newsletterRescueKeywords: [
    'interview', 'meeting', 'appointment', 'booking', 'booked', 'reservation',
    'itinerary', 'flight', 'boarding', 'e-ticket', 'ticket', 'pnr',
    'invoice', 'bill', 'payment due', 'due date', 'statement', 'emi',
    'exam', 'admit card', 'hall ticket', 'deadline', 'webinar', 'scheduled',
    'rescheduled', 'confirmed', 'confirmation', 'invitation',
    'placement', 'shortlist', 'shortlisted', 'internship', 'selected', 'registration',
    'assignment', 'quiz', 'viva', 'submission',
  ],
  autoAddConfidence: 0.8,
  suggestConfidence: 0.5,
  reminderMinutes: [1440, 60],
  skipCalendarInvites: true,
  readerNames: [],
  uncommittedMaxConfidence: 0.7,
  forwardedFrom: [],
  forwardedLabel: 'College',
};
