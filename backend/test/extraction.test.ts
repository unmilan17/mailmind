import { describe, expect, it } from 'vitest';
import { BadAiResponseError, parseAnalysisResponse, parseJsonLoose, validateEvent } from '../src/core/extraction';
import type { ExtractedEvent } from '../src/core/types';

const event = (over: Record<string, unknown> = {}) => ({
  is_event: true,
  title: 'Interview with Acme',
  start_iso: '2026-12-16T11:00:00+05:30',
  end_iso: '2026-12-16T12:00:00+05:30',
  all_day: false,
  location: '',
  meeting_link: 'https://meet.google.com/abc-defg-hij',
  confidence: 0.93,
  committed: true,
  category: 'interview',
  source_summary: 'Round 2 interview.',
  ...over,
});

describe('parseJsonLoose', () => {
  it('accepts plain JSON, fenced JSON and JSON with chatter', () => {
    expect(parseJsonLoose('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Here you go: {"a":1} hope it helps')).toEqual({ a: 1 });
  });
  it('throws BadAiResponseError on garbage', () => {
    expect(() => parseJsonLoose('not json')).toThrow(BadAiResponseError);
  });
});

describe('validateEvent', () => {
  it('accepts a timed event', () => {
    const v = validateEvent(event()) as ExtractedEvent;
    expect(v.allDay).toBe(false);
    expect(v.startMs).toBe(Date.UTC(2026, 11, 16, 5, 30));
    expect(v.endMs - v.startMs).toBe(3600_000);
    expect(v.meetingLink).toBe('https://meet.google.com/abc-defg-hij');
  });
  it('defaults the end to start + 60 min when missing or before start', () => {
    const a = validateEvent(event({ end_iso: '' })) as ExtractedEvent;
    expect(a.endMs - a.startMs).toBe(3600_000);
    const b = validateEvent(event({ end_iso: '2026-12-16T10:00:00+05:30' })) as ExtractedEvent;
    expect(b.endMs - b.startMs).toBe(3600_000);
  });
  it('makes all-day events with an exclusive end date', () => {
    const v = validateEvent(event({ all_day: true, start_iso: '2026-12-20', end_iso: '2026-12-20', category: 'bill_due' })) as ExtractedEvent;
    expect(v).toMatchObject({ allDay: true, startDate: '2026-12-20', endDateExclusive: '2026-12-21', category: 'bill_due' });
  });
  it('treats a date-only start as all-day even if all_day is false', () => {
    expect((validateEvent(event({ start_iso: '2026-12-20', end_iso: '' })) as ExtractedEvent).allDay).toBe(true);
  });
  it('converts a timed start to its IST date for all-day events', () => {
    const v = validateEvent(event({ all_day: true, start_iso: '2026-12-20T23:30:00+05:30', end_iso: '' })) as ExtractedEvent;
    expect(v.startDate).toBe('2026-12-20');
  });
  it('normalises confidence, category and links', () => {
    const v = validateEvent(event({ confidence: 85, category: 'Party', meeting_link: 'not a url' })) as ExtractedEvent;
    expect(v.confidence).toBe(0.85);
    expect(v.category).toBe('other');
    expect(v.meetingLink).toBe('');
    expect((validateEvent(event({ confidence: 'high' })) as ExtractedEvent).confidence).toBe(0);
  });
  it('keeps only real meeting links and treats a missing committed flag as false', () => {
    const v = validateEvent(event({ meeting_link: 'https://paniit.org/register', committed: undefined })) as ExtractedEvent;
    expect(v.meetingLink).toBe('');
    expect(v.committed).toBe(false);
    expect((validateEvent(event()) as ExtractedEvent).committed).toBe(true);
  });
  it('rejects bad events with a reason', () => {
    expect(validateEvent(event({ title: '  ' }))).toBe('missing title');
    expect(validateEvent(event({ start_iso: 'next Tuesday' }))).toMatch(/bad start_iso/);
    expect(validateEvent(event({ end_iso: '2026-02-30' }))).toMatch(/bad end_iso/);
    expect(validateEvent(event({ is_event: false }))).toBe('is_event is false');
    expect(validateEvent(null)).toBe('event is not an object');
  });
});

describe('parseAnalysisResponse', () => {
  const reply = (results: unknown[]) => JSON.stringify({ results });
  const result = (id: string, over: Record<string, unknown> = {}) => ({
    email_id: id,
    gist: 'Acme invites you to round 2',
    category: 'Work',
    needs_action: true,
    action: 'Confirm by Friday',
    events: [event()],
    ...over,
  });

  it('parses valid results', () => {
    const r = parseAnalysisResponse(reply([result('m1'), result('m2', { events: [], needs_action: false })]), ['m1', 'm2']);
    expect(r.missingIds).toEqual([]);
    expect(r.analyses).toHaveLength(2);
    expect(r.analyses[0].events).toHaveLength(1);
    expect(r.analyses[1]).toMatchObject({ needsAction: false, action: '', events: [] });
  });
  it('reports missing ids and ignores unknown ones', () => {
    const r = parseAnalysisResponse(reply([result('m1'), result('zzz')]), ['m1', 'm2']);
    expect(r.missingIds).toEqual(['m2']);
    expect(r.warnings.join()).toMatch(/unknown email_id "zzz"/);
  });
  it('drops invalid events but keeps the email, with a warning', () => {
    const r = parseAnalysisResponse(reply([result('m1', { events: [event({ start_iso: '?' }), event()] })]), ['m1']);
    expect(r.analyses[0].events).toHaveLength(1);
    expect(r.warnings[0]).toMatch(/m1 event #1 dropped/);
  });
  it('caps events per email at 3 and falls back on bad categories', () => {
    const r = parseAnalysisResponse(reply([result('m1', { category: 'Spam', events: [event(), event(), event(), event()] })]), ['m1']);
    expect(r.analyses[0].events).toHaveLength(3);
    expect(r.analyses[0].category).toBe('Other');
  });
  it('throws on a reply without a results array', () => {
    expect(() => parseAnalysisResponse('{"foo": []}', ['m1'])).toThrow(BadAiResponseError);
    expect(() => parseAnalysisResponse('oops', ['m1'])).toThrow(BadAiResponseError);
  });
});
