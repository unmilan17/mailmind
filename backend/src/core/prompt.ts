/**
 * The AI prompt and the JSON schema of its answer. Pure: unit-tested in Node.
 * One call analyses a batch of emails: a gist for summaries plus any events.
 */
import { buildDateHints, istLabel } from './dates';
import { EMAIL_CATEGORIES, EVENT_CATEGORIES } from './types';

export interface PromptEmail {
  id: string;
  receivedAtMs: number;
  from: string;
  subject: string;
  text: string;
}

/**
 * System prompt. `readerNames` (from settings) lets the AI check whether a
 * shortlist / schedule actually includes the reader.
 */
export function buildSystemPrompt(readerNames: string[]): string {
  const who = readerNames.length
    ? `\n\nThe reader appears in emails as: ${readerNames.map((n) => `"${n}"`).join(', ')}. ` +
      'When an email lists specific people (shortlists, selected candidates, interview slots, seating plans), ' +
      'set committed=true only if one of these names/IDs appears in that list; if it does not appear or the list is cut off, committed=false.'
    : '';
  return SYSTEM_PROMPT + who;
}

export const SYSTEM_PROMPT = `You are MailMind, an assistant that reads a student's emails in India and extracts calendar events and one-line summaries.

For EVERY email in the input, return exactly one result with the same email_id.

Summary fields:
- gist: one short line (max 120 chars): who wants what / what happened. No greetings.
- category: one of ${EMAIL_CATEGORIES.join(', ')}. College, academic, internship and job mail count as Work.
- needs_action: true only if the reader must do something (reply, pay, submit, register, attend, confirm).
- action: what to do and by when, in max 80 chars; "" if needs_action is false.

Events: list things the reader may want on their calendar: meetings, interviews, exams, classes that are rescheduled or one-off, appointments, flights/trains, deadlines, bill due dates, events they registered for. Use [] if there are none. Max 3 per email.
- is_event: true for every item you list.
- title: short and specific, e.g. "Interview with Acme (Round 2)", "Electricity bill due ₹1,240", "DSA assignment 3 deadline".
- Dates: resolve relative dates ("tomorrow", "next Tuesday", "this Friday") against the date the email was sent, using the date table given with each email. If a year is missing, use the next such date on or after the sent date.
- start_iso / end_iso: ISO 8601 WITH a UTC offset, e.g. "2026-12-16T11:00:00+05:30". Times written without a timezone in these emails are India time (+05:30). For flights use each airport's local offset.
- If no end time is given, set end_iso to "".
- all_day: true when there is a date but no time (bill due dates, deadlines without a time, exams with only a date). Then start_iso and end_iso are plain dates "YYYY-MM-DD"; end_iso is the LAST day (same as start for one day).
- Deadlines with a time: end_iso = the deadline, start_iso = 30 minutes earlier.
- location: physical place or "", meeting_link: a Zoom/Meet/Teams/Webex URL copied exactly from the email or "".
- category: one of ${EVENT_CATEGORIES.join(', ')}.
- committed: true ONLY if the reader personally has to be there or act: they are booked (flight, ticket, appointment), registered, selected/shortlisted, invited by name, or it is mandatory for them (their exam, their course deadline, their bill, their interview). false for open-to-all talks, "apply/register if interested", promotions, general announcements, and lists the reader is not on.
- confidence (0 to 1) that the date and time you extracted are correct and refer to a real event:
  0.9+ = explicit date (and time if relevant) stated clearly in the email.
  0.6-0.8 = date is inferred, tentative ("likely", "tentatively"), or the time is missing for something that has one.
  below 0.5 = vague ("sometime next week"), or the event already happened before the email was sent.
- source_summary: one sentence explaining the event, for the calendar description.

Never invent dates, links or places that are not in the email. Do not list OTPs, newsletters or past events as events.`;

/** Formats one batch of emails for the AI. */
export function buildUserPrompt(emails: PromptEmail[]): string {
  const blocks = emails.map((e) =>
    [
      `<email id="${e.id}">`,
      `Sent: ${istLabel(e.receivedAtMs)}`,
      `Next 14 days after sending: ${buildDateHints(e.receivedAtMs)}`,
      `From: ${e.from}`,
      `Subject: ${e.subject}`,
      '',
      e.text || '(empty body)',
      '</email>',
    ].join('\n'),
  );
  return `Analyse these ${emails.length} email(s).\n\n${blocks.join('\n\n')}`;
}

const str = { type: 'string' };

/** JSON Schema of the AI's answer (sent as the response format). */
export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          email_id: str,
          gist: str,
          category: { type: 'string', enum: [...EMAIL_CATEGORIES] },
          needs_action: { type: 'boolean' },
          action: str,
          events: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                is_event: { type: 'boolean' },
                title: str,
                start_iso: str,
                end_iso: str,
                all_day: { type: 'boolean' },
                location: str,
                meeting_link: str,
                confidence: { type: 'number' },
                committed: { type: 'boolean' },
                category: { type: 'string', enum: [...EVENT_CATEGORIES] },
                source_summary: str,
              },
              required: [
                'is_event', 'title', 'start_iso', 'end_iso', 'all_day', 'location',
                'meeting_link', 'confidence', 'committed', 'category', 'source_summary',
              ],
            },
          },
        },
        required: ['email_id', 'gist', 'category', 'needs_action', 'action', 'events'],
      },
    },
  },
  required: ['results'],
} as const;
