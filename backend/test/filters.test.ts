import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../src/config';
import { evaluateEmail, findKeyword, matchSender, parseAddress } from '../src/core/filters';
import type { EmailMessage } from '../src/core/types';

function email(over: Partial<EmailMessage> = {}): EmailMessage {
  return {
    id: 'm1',
    threadId: 't1',
    receivedAtMs: 0,
    from: 'Asha <asha@example.com>',
    fromName: 'Asha',
    fromEmail: 'asha@example.com',
    subject: 'Hello',
    snippet: '',
    labelIds: ['INBOX'],
    headers: { listUnsubscribe: '', listId: '', precedence: '', messageId: '', deliveredTo: [], xForwardedFor: '' },
    plain: '',
    html: '',
    hasCalendarInvite: false,
    ...over,
  };
}

const settings = (over: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...over });

describe('parseAddress', () => {
  it('parses name + address', () => {
    expect(parseAddress('"Rao, Asha" <Asha@Example.COM>')).toEqual({ name: 'Rao, Asha', email: 'asha@example.com' });
  });
  it('parses a bare address', () => {
    expect(parseAddress('bob@x.io')).toEqual({ name: '', email: 'bob@x.io' });
  });
});

describe('matchSender', () => {
  const list = ['boss@work.com', 'spam.com', '@news.example.org'];
  it('matches exact addresses', () => expect(matchSender('Boss@Work.com', list)).toBe('boss@work.com'));
  it('does not match other people at the same domain as an exact entry', () =>
    expect(matchSender('intern@work.com', list)).toBeNull());
  it('matches domains and subdomains', () => {
    expect(matchSender('a@spam.com', list)).toBe('spam.com');
    expect(matchSender('a@mail.spam.com', list)).toBe('spam.com');
    expect(matchSender('a@news.example.org', list)).toBe('@news.example.org');
  });
  it('does not match look-alike domains', () => expect(matchSender('a@notspam.com', list)).toBeNull());
});

describe('findKeyword', () => {
  it('matches whole words/phrases only', () => {
    expect(findKeyword('Your flight is confirmed', ['flight'])).toBe('flight');
    expect(findKeyword('Payment due tomorrow', ['payment due'])).toBe('payment due');
    expect(findKeyword('Billing update', ['bill'])).toBeNull();
  });
});

describe('evaluateEmail', () => {
  it('processes a normal email', () => expect(evaluateEmail(email(), settings())).toBeNull());

  it('skips promotions and social categories', () => {
    expect(evaluateEmail(email({ labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'] }), settings())?.code).toBe('category');
    expect(evaluateEmail(email({ labelIds: ['CATEGORY_SOCIAL'] }), settings())?.code).toBe('category');
    expect(evaluateEmail(email({ labelIds: ['CATEGORY_UPDATES'] }), settings())).toBeNull();
  });

  it('skips newsletters unless the subject contains a rescue keyword', () => {
    const headers = { listUnsubscribe: '<mailto:u@x.com>', listId: '', precedence: '', messageId: '', deliveredTo: [], xForwardedFor: '' };
    expect(evaluateEmail(email({ headers, subject: 'Weekly digest' }), settings())?.code).toBe('newsletter');
    expect(evaluateEmail(email({ headers, subject: 'Your flight booking is confirmed' }), settings())).toBeNull();
    expect(evaluateEmail(email({ headers }), settings({ skipNewsletters: false }))).toBeNull();
  });

  it('does not treat Google Groups lists (college/club lists) as newsletters', () => {
    const headers = {
      listUnsubscribe: '<mailto:googlegroups-manage+1+unsubscribe@googlegroups.com>, <https://groups.google.com/a/college.ac.in/group/cdc/subscribe>',
      listId: '<cdc.college.ac.in>', precedence: 'list', messageId: '', deliveredTo: [], xForwardedFor: '',
    };
    expect(evaluateEmail(email({ headers, subject: 'Re: Company X | Season 2026' }), settings())).toBeNull();
  });
  it('rescues placement mail and names the list when skipping', () => {
    const headers = { listUnsubscribe: '<mailto:u@x.com>', listId: '<news.x.com>', precedence: '', messageId: '', deliveredTo: [], xForwardedFor: '' };
    expect(evaluateEmail(email({ headers, subject: 'TCS R&I | Placement Season 2026' }), settings())).toBeNull();
    expect(evaluateEmail(email({ headers, subject: 'Weekly digest' }), settings())?.detail).toBe('has List-Unsubscribe header (list news.x.com)');
  });

  it('applies the blocklist, and the allowlist overrides everything', () => {
    expect(evaluateEmail(email(), settings({ senderBlocklist: ['example.com'] }))?.code).toBe('blocklist');
    const e = email({ labelIds: ['CATEGORY_PROMOTIONS'] });
    expect(evaluateEmail(e, settings({ senderAllowlist: ['asha@example.com'], senderBlocklist: ['example.com'] }))).toBeNull();
  });
});
