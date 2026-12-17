import { describe, expect, it } from 'vitest';
import { gmailSearchQuery, gmailThreadLink, sourceQuery } from '../src/core/links';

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

describe('gmailSearchQuery', () => {
  it('searches by sender address and subject', () => {
    expect(gmailSearchQuery('Vice President <vp.gym@college.ac.in>', 'Inter-hall "sports" meet')).toBe(
      'from:vp.gym@college.ac.in subject:"Inter-hall sports meet"',
    );
  });
  it('takes a bare address and keeps long subjects to their first words', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen';
    expect(gmailSearchQuery('a@b.com', long)).toBe('from:a@b.com subject:"one two three four five six seven eight nine ten eleven twelve"');
  });
  it('leaves out what it does not know', () => {
    expect(gmailSearchQuery('Someone', '')).toBe('');
    expect(gmailSearchQuery('', 'Hello')).toBe('subject:"Hello"');
  });
});

describe('sourceQuery', () => {
  it('reads the From and Subject lines of an event description', () => {
    const description = 'Sanity check before the test.\n\nFrom: Placement Cell <placements@college.ac.in>\nSubject: System sanity check on Dec 16\nOpen email: https://mail.google.com/mail/u/0/#all/1\n\nAdded by MailMind (confidence 90%, exam).';
    expect(sourceQuery(description)).toBe('from:placements@college.ac.in subject:"System sanity check on Dec 16"');
  });
  it('is empty for events MailMind did not write', () => {
    expect(sourceQuery('Team lunch')).toBe('');
  });
});
