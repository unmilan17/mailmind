import { describe, expect, it } from 'vitest';
import { gmailThreadLink } from '../src/core/links';

describe('gmailThreadLink', () => {
  it('targets the given account', () => {
    expect(gmailThreadLink('18c2a', 'me+tag@example.com')).toBe(
      'https://mail.google.com/mail/?authuser=me%2Btag%40example.com#all/18c2a',
    );
  });
  it('falls back to the first signed-in account', () => {
    expect(gmailThreadLink('18c2a')).toBe('https://mail.google.com/mail/u/0/#all/18c2a');
  });
});
