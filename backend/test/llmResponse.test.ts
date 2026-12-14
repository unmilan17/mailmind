import { describe, expect, it } from 'vitest';
import { extractChatCompletionText, extractGeminiText, retryAfterMs } from '../src/core/llmResponse';

describe('extractGeminiText', () => {
  it('reads the Interactions API shape (steps → model_output)', () => {
    const body = {
      status: 'completed',
      steps: [
        { type: 'thought', content: [{ type: 'text', text: 'thinking…' }] },
        { type: 'model_output', content: [{ type: 'text', text: '{"a":' }, { type: 'text', text: '1}' }] },
      ],
    };
    expect(extractGeminiText(body)).toEqual({ text: '{"a":1}', status: 'completed' });
  });
  it('prefers output_text when present', () => {
    expect(extractGeminiText({ output_text: 'x', steps: [] }).text).toBe('x');
  });
  it('falls back to the legacy generateContent shape', () => {
    const body = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hi' }] } }] };
    expect(extractGeminiText(body)).toEqual({ text: 'hi', status: 'STOP' });
  });
  it('returns empty text for unknown shapes', () => {
    expect(extractGeminiText({ foo: 1 }).text).toBe('');
    expect(extractGeminiText(null).text).toBe('');
  });
});

describe('extractChatCompletionText', () => {
  it('reads choices[0].message.content', () => {
    expect(extractChatCompletionText({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] })).toEqual({
      text: '{}',
      status: 'stop',
    });
  });
});

describe('retryAfterMs', () => {
  it('parses seconds and HTTP dates, capped', () => {
    expect(retryAfterMs('5', 0)).toBe(5000);
    expect(retryAfterMs('999', 0)).toBe(30_000);
    const now = Date.parse('2026-12-09T09:00:00Z');
    expect(retryAfterMs('Wed, 09 Dec 2026 09:00:10 GMT', now)).toBe(10_000);
    expect(retryAfterMs(undefined, 0)).toBe(0);
    expect(retryAfterMs('soon', 0)).toBe(0);
  });
});
