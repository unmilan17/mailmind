import { describe, expect, it } from 'vitest';
import { encodeSetupFragment } from '@mailmind/shared/client';
import { parseFirstBox } from '../src/connection';

const conn = { url: 'https://script.google.com/macros/s/AKfycbx_0123456789abcdefghij/exec', token: 'ab12'.repeat(16) };

describe('first box on the Connect screen', () => {
  it('recognises a full setup link', () => {
    expect(parseFirstBox(`https://example.github.io/mailmind/#${encodeSetupFragment(conn)}`)).toEqual({ conn });
  });
  it('recognises a bare #connect= fragment with spaces around it', () => {
    expect(parseFirstBox(`  #${encodeSetupFragment(conn)} `)).toEqual({ conn });
  });
  it('treats anything else as the Web App URL', () => {
    expect(parseFirstBox(` ${conn.url} `)).toEqual({ url: conn.url });
  });
  it('a damaged setup link falls back to a URL (and then fails validation)', () => {
    expect(parseFirstBox('https://x/#connect=nonsense')).toEqual({ url: 'https://x/#connect=nonsense' });
  });
});

describe('desktop screens use only shared components', () => {
  it('no className or style in the widget screens', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['App.tsx', 'Connect.tsx', 'Widget.tsx']) {
      expect(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), f).not.toMatch(/className=|style=\{/);
    }
  });
});
