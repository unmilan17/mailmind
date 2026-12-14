/**
 * Validates the AI's JSON answer and turns it into EmailAnalysis objects.
 * Never trusts the model: every field is type-checked and normalised.
 * Pure: unit-tested in Node.
 */
import { CONFIG } from '../config';
import { isMeetingUrl } from './clean';
import { addDays, istDate, istDayStartMs, parseIsoDate } from './dates';
import {
  EMAIL_CATEGORIES,
  EVENT_CATEGORIES,
  type EmailAnalysis,
  type EmailCategory,
  type EventCategory,
  type ExtractedEvent,
} from './types';

export class BadAiResponseError extends Error {}

/** Parses JSON, tolerating ```json fences or text around the object. */
export function parseJsonLoose(text: string): unknown {
  const t = (text || '').trim();
  try {
    return JSON.parse(t);
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
    const candidate = fenced ? fenced[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      throw new BadAiResponseError('AI reply is not valid JSON');
    }
  }
}

const asString = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof v !== 'string') return fallback;
  const hit = allowed.find((a) => a.toLowerCase() === v.trim().toLowerCase());
  return hit || fallback;
}

/** Only real meeting links (Meet/Zoom/Teams/…) are kept; registration pages etc. are dropped. */
function cleanMeetingUrl(v: unknown): string {
  const s = asString(v, 500);
  return /^https?:\/\/\S+$/i.test(s) && isMeetingUrl(s) ? s : '';
}

/**
 * Validates one event. Returns the event, or a string saying why it was dropped.
 */
export function validateEvent(raw: unknown): ExtractedEvent | string {
  if (!raw || typeof raw !== 'object') return 'event is not an object';
  const e = raw as Record<string, unknown>;
  if (e.is_event === false) return 'is_event is false';

  const title = asString(e.title, 200);
  if (!title) return 'missing title';

  const start = parseIsoDate(asString(e.start_iso, 40));
  if (!start) return `bad start_iso "${String(e.start_iso)}"`;
  const endRaw = asString(e.end_iso, 40);
  const end = endRaw ? parseIsoDate(endRaw) : null;
  if (endRaw && !end) return `bad end_iso "${endRaw}"`;

  let conf = typeof e.confidence === 'number' && Number.isFinite(e.confidence) ? e.confidence : 0;
  if (conf > 1 && conf <= 100) conf = conf / 100; // model answered in percent
  conf = Math.min(1, Math.max(0, conf));

  const common = {
    title,
    location: asString(e.location, 300),
    meetingLink: cleanMeetingUrl(e.meeting_link),
    confidence: conf,
    // Missing/invalid → false: the safe side (the event becomes a suggestion, not auto-added).
    committed: e.committed === true,
    category: oneOf<EventCategory>(e.category, EVENT_CATEGORIES, 'other'),
    sourceSummary: asString(e.source_summary, 500),
  };

  // All-day if the model says so OR if it only gave a date.
  const allDay = e.all_day === true || start.kind === 'date';
  if (allDay) {
    const startDate = start.kind === 'date' ? start.date : istDate(start.ms);
    let lastDay = startDate;
    if (end) lastDay = end.kind === 'date' ? end.date : istDate(end.ms);
    if (lastDay < startDate) lastDay = startDate;
    const endDateExclusive = addDays(lastDay, 1);
    return {
      ...common,
      allDay: true,
      startDate,
      endDateExclusive,
      startMs: istDayStartMs(startDate),
      endMs: istDayStartMs(endDateExclusive),
    };
  }

  const startMs = (start as { ms: number }).ms;
  let endMs = end && end.kind === 'datetime' ? end.ms : 0;
  if (!endMs || endMs <= startMs) endMs = startMs + CONFIG.events.defaultDurationMinutes * 60 * 1000;
  return { ...common, allDay: false, startMs, endMs, startDate: '', endDateExclusive: '' };
}


export interface ParseResult {
  analyses: EmailAnalysis[];
  /** Ids we asked about but got no valid result for. */
  missingIds: string[];
  /** Non-fatal problems (dropped events etc.), for the log. */
  warnings: string[];
}

/**
 * Validates a whole AI reply for a batch.
 * Throws BadAiResponseError when the reply is unusable (caller retries once).
 */
export function parseAnalysisResponse(text: string, expectedIds: string[]): ParseResult {
  const data = parseJsonLoose(text);
  const results =
    data && typeof data === 'object' && Array.isArray((data as { results?: unknown }).results)
      ? ((data as { results: unknown[] }).results)
      : null;
  if (!results) throw new BadAiResponseError('AI reply has no "results" array');

  const warnings: string[] = [];
  const byId = new Map<string, EmailAnalysis>();
  const expected = new Set(expectedIds);

  for (const r of results) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const id = asString(o.email_id, 100);
    if (!expected.has(id)) {
      warnings.push(`ignored result for unknown email_id "${id}"`);
      continue;
    }
    const events: ExtractedEvent[] = [];
    const rawEvents = Array.isArray(o.events) ? o.events.slice(0, 3) : [];
    rawEvents.forEach((ev, i) => {
      const v = validateEvent(ev);
      if (typeof v === 'string') warnings.push(`${id} event #${i + 1} dropped: ${v}`);
      else events.push(v);
    });
    const needsAction = o.needs_action === true;
    byId.set(id, {
      emailId: id,
      gist: asString(o.gist, 200),
      category: oneOf<EmailCategory>(o.category, EMAIL_CATEGORIES, 'Other'),
      needsAction,
      action: needsAction ? asString(o.action, 160) : '',
      events,
    });
  }

  const missingIds = expectedIds.filter((id) => !byId.has(id));
  return { analyses: [...byId.values()], missingIds, warnings };
}
