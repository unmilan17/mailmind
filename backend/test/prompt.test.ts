import { describe, expect, it } from 'vitest';
import { RESPONSE_SCHEMA, SYSTEM_PROMPT, buildSystemPrompt, buildUserPrompt } from '../src/core/prompt';
import { sheetSafe } from '../src/core/sheetSafe';

describe('buildUserPrompt', () => {
  it('includes id, sent time in IST, date table, sender and body', () => {
    const p = buildUserPrompt([
      { id: 'm1', receivedAtMs: Date.UTC(2026, 11, 9, 9, 0), from: 'HR <hr@acme.com>', subject: 'Interview', text: 'See you next Tuesday at 11.' },
    ]);
    expect(p).toContain('<email id="m1">');
    expect(p).toContain('Sent: Wednesday 2026-12-09 14:30 IST');
    expect(p).toContain('Tue 2026-12-15');
    expect(p).toContain('See you next Tuesday at 11.');
  });
  it('marks empty bodies', () => {
    expect(buildUserPrompt([{ id: 'x', receivedAtMs: 0, from: '', subject: '', text: '' }])).toContain('(empty body)');
  });
});

describe('prompt and schema stay in sync', () => {
  it('requires every field the prompt describes', () => {
    const ev = RESPONSE_SCHEMA.properties.results.items.properties.events.items;
    for (const field of ev.required) expect(SYSTEM_PROMPT).toContain(field);
  });
});

describe('buildSystemPrompt', () => {
  it('tells the AI who the reader is, only when names are set', () => {
    expect(buildSystemPrompt([])).toBe(SYSTEM_PROMPT);
    const p = buildSystemPrompt(['Asha Rao', '23EE0001']);
    expect(p).toContain('"Asha Rao", "23EE0001"');
    expect(p).toContain('committed=true only if');
  });
});

describe('sheetSafe', () => {
  it('neutralises formula-looking text', () => {
    expect(sheetSafe('=IMPORTXML("http://evil")')).toBe(`'=IMPORTXML("http://evil")`);
    expect(sheetSafe('+91 98765')).toBe(`'+91 98765`);
    expect(sheetSafe('-5 off')).toBe(`'-5 off`);
    expect(sheetSafe('@channel')).toBe(`'@channel`);
  });
  it('leaves normal values alone', () => {
    expect(sheetSafe('Hello')).toBe('Hello');
    expect(sheetSafe(42)).toBe(42);
    expect(sheetSafe(true)).toBe(true);
    expect(sheetSafe(null)).toBe('');
  });
});
