import { describe, expect, it } from 'vitest';
import { BadRequestError } from '../src/core/errors';
import { buildOverviewInput, buildSummary, resolveRange, type StoredEmail } from '../src/core/summary';

const NOW = Date.UTC(2026, 11, 14, 9, 0); // Mon 2026-12-14 14:30 IST
const H = 3_600_000;

describe('resolveRange', () => {
  it('today starts at 00:00 IST', () => {
    const r = resolveRange({ kind: 'today' }, NOW);
    expect(new Date(r.fromMs).toISOString()).toBe('2026-12-13T18:30:00.000Z');
    expect(r.toMs).toBe(NOW);
    expect(r.label).toBe('Today');
  });
  it('last24h and last7d', () => {
    expect(resolveRange({ kind: 'last24h' }, NOW).fromMs).toBe(NOW - 24 * H);
    expect(resolveRange({ kind: 'last7d' }, NOW).fromMs).toBe(NOW - 7 * 24 * H);
    expect(resolveRange({ kind: 'last30d' }, NOW)).toMatchObject({ fromMs: NOW - 30 * 24 * H, label: 'Last 30 days' });
  });
  it('custom dates are whole IST days with an inclusive end', () => {
    const r = resolveRange({ kind: 'custom', from: '2026-12-01', to: '2026-12-03' }, NOW);
    expect(new Date(r.fromMs).toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(new Date(r.toMs).toISOString()).toBe('2026-12-03T18:30:00.000Z');
    expect(r.label).toBe('2026-12-01 → 2026-12-03');
  });
  it('custom date-times are exact', () => {
    const r = resolveRange({ kind: 'custom', from: '2026-12-14T09:00:00+05:30', to: '2026-12-14T12:00:00+05:30' }, NOW);
    expect(r.toMs - r.fromMs).toBe(3 * H);
  });
  it('rejects bad ranges', () => {
    const bad = [
      undefined,
      { kind: 'yesterday' },
      { kind: 'custom', from: 'last week', to: '2026-12-03' },
      { kind: 'custom', from: '2026-12-05', to: '2026-12-03' },
      { kind: 'custom', from: '2026-01-01', to: '2026-12-31' },
    ];
    for (const r of bad) expect(() => resolveRange(r as never, NOW)).toThrow(BadRequestError);
  });
});

const row = (over: Partial<StoredEmail>): StoredEmail => ({
  messageId: 'm',
  threadId: 't',
  receivedMs: NOW - H,
  fromEmail: 'a@x.com',
  fromName: 'Asha',
  subject: 'Subj',
  category: 'Work',
  needsAction: false,
  action: '',
  gist: 'gist',
  eventCount: 0,
  link: 'https://mail/x',
  ...over,
});

describe('buildSummary', () => {
  const emails = [
    row({ messageId: 'old', receivedMs: NOW - 30 * H }), // outside last24h
    row({ messageId: 'w1', receivedMs: NOW - 5 * H, gist: 'Older work mail' }),
    row({ messageId: 'w2', receivedMs: NOW - 1 * H, needsAction: true, action: 'Reply by Fri' }),
    row({ messageId: 'f1', category: 'Finance', needsAction: true, action: 'Pay ₹1,240' }),
    row({ messageId: 's1', category: 'Skipped', gist: 'skipped: newsletter', fromName: '' }),
    row({ messageId: 'p1', category: 'Personal' }),
  ];
  const s = buildSummary(emails, resolveRange({ kind: 'last24h' }, NOW), NOW, NOW - 72 * H, 'ov');

  it('counts emails in the window only', () => {
    expect(s.totals).toEqual({ emails: 5, analysed: 4, skipped: 1, needsAction: 2 });
  });
  it('lists needs-action first and orders groups Work → Finance → Personal → … → Skipped', () => {
    expect(s.needsAction.map((l) => l.id).sort()).toEqual(['f1', 'w2']);
    expect(s.groups.map((g) => g.category)).toEqual(['Work', 'Finance', 'Personal', 'Skipped']);
  });
  it('sorts newest first within a group and falls back to the address as sender', () => {
    expect(s.groups[0].emails.map((l) => l.id)).toEqual(['w2', 'w1']);
    expect(s.groups[3].emails[0].from).toBe('a@x.com');
  });
  it('never includes email bodies, only gist-level fields', () => {
    expect(Object.keys(s.groups[0].emails[0]).sort()).toEqual(
      ['action', 'category', 'from', 'fromEmail', 'gist', 'gmailQuery', 'id', 'link', 'needsAction', 'receivedIso', 'subject', 'threadId'],
    );
  });
  it('builds overview input with actions first and no skipped mail', () => {
    const input = buildOverviewInput(s);
    const lines = input.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/ACTION:/);
    expect(input).not.toContain('newsletter');
  });
  it('handles an empty window', () => {
    const empty = buildSummary([], resolveRange({ kind: 'today' }, NOW), NOW, NOW);
    expect(empty.totals.emails).toBe(0);
    expect(empty.groups).toEqual([]);
  });
});
