import { describe, expect, it } from 'vitest';
import { tokensEqual } from '../src/core/auth';
import { readerNotInPeopleList } from '../src/core/decide';

const TOKEN = 'a'.repeat(30) + '0123456789abcdef0123456789abcdef01';

describe('tokensEqual', () => {
  it('accepts only the exact token', () => {
    expect(tokensEqual(TOKEN, TOKEN)).toBe(true);
    expect(tokensEqual(TOKEN.slice(0, -1), TOKEN)).toBe(false);
    expect(tokensEqual(`${TOKEN}x`, TOKEN)).toBe(false);
    expect(tokensEqual(TOKEN.replace(/1$/, '2'), TOKEN)).toBe(false);
    expect(tokensEqual('', TOKEN)).toBe(false);
    expect(tokensEqual(undefined, TOKEN)).toBe(false);
    expect(tokensEqual(123, TOKEN)).toBe(false);
  });
  it('refuses everything when the stored token is missing or too short', () => {
    expect(tokensEqual('', '')).toBe(false);
    expect(tokensEqual('short', 'short')).toBe(false);
  });
});

describe('readerNotInPeopleList', () => {
  const names = ['Asha Rao', '23EE09999'];
  it('flags a shortlist that does not mention the reader', () => {
    expect(readerNotInPeopleList('Final shortlist and interview schedule', '1. Ravi 2. Meena', names)).toBe(true);
  });
  it('passes when the reader is mentioned (any name, any case)', () => {
    expect(readerNotInPeopleList('Final shortlist', 'Shortlisted: ravi, ASHA RAO, meena', names)).toBe(false);
    expect(readerNotInPeopleList('Interview slots', '<td>23ee09999</td><td>10:30</td>', names)).toBe(false);
  });
  it('ignores emails that are not lists of people', () => {
    expect(readerNotInPeopleList('Your flight booking', 'PNR BY7UWP', names)).toBe(false);
  });
  it('does nothing until names are configured', () => {
    expect(readerNotInPeopleList('Final shortlist', '1. Ravi', [])).toBe(false);
  });
});
