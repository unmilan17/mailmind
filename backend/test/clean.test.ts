import { describe, expect, it } from 'vitest';
import {
  READER_MENTIONS_HEADER,
  TRUNCATION_MARK,
  appendReaderMentions,
  cleanEmailBody,
  decodeEntities,
  htmlToText,
  isForwardEmail,
  normalizeWhitespace,
  removeHtmlBlockquotes,
  stripQuotedReplies,
  stripSignature,
  stripTrackingJunk,
  truncate,
} from '../src/core/clean';

describe('decodeEntities', () => {
  it('decodes named, decimal and hex entities', () => {
    expect(decodeEntities('A &amp; B &lt;3 &#8377;500 &#x20B9;5 &rsquo;')).toBe('A & B <3 ₹500 ₹5 ’');
  });
  it('removes invisible preheader entities and leaves unknown ones alone', () => {
    expect(decodeEntities('a&zwnj;b &foo; c')).toBe('ab &foo; c');
  });
  it('ignores out-of-range code points', () => {
    expect(decodeEntities('x&#99999999;y')).toBe('xy');
  });
});

describe('htmlToText', () => {
  it('drops style/script/comments and converts block tags to newlines', () => {
    const html =
      '<html><head><style>p{color:red}</style></head><body><!-- hi --><p>Hello&nbsp;there</p>' +
      '<div>Line two<br>Line three</div><ul><li>One</li><li>Two</li></ul><script>x()</script></body></html>';
    // A paragraph followed by a div reads as two paragraphs: one blank line between them.
    expect(htmlToText(html)).toBe('Hello there\n\nLine two\nLine three\n\n- One\n- Two');
  });
  it('keeps meeting link URLs but not other hrefs', () => {
    const html =
      '<p><a href="https://meet.google.com/abc-defg-hij">Join meeting</a> or ' +
      '<a href="https://track.example.com/c?u=123">read more</a></p>';
    expect(htmlToText(html)).toBe('Join meeting https://meet.google.com/abc-defg-hij or read more');
  });
  it('separates table cells', () => {
    expect(htmlToText('<table><tr><td>Date</td><td>12 Dec</td></tr></table>')).toBe('Date 12 Dec');
  });
});

describe('removeHtmlBlockquotes', () => {
  it('removes nested blockquotes', () => {
    const html = 'Reply<blockquote>old <blockquote>older</blockquote> still old</blockquote>end';
    expect(removeHtmlBlockquotes(html)).toBe('Replyend');
  });
});

describe('isForwardEmail', () => {
  it('detects forwards by subject or body marker', () => {
    expect(isForwardEmail('Fwd: Ticket', '')).toBe(true);
    expect(isForwardEmail('FW: Ticket', '')).toBe(true);
    expect(isForwardEmail('Ticket', '---------- Forwarded message ---------\nFrom: x')).toBe(true);
    expect(isForwardEmail('Re: Ticket', 'hello')).toBe(false);
  });
});

describe('stripQuotedReplies', () => {
  it('cuts at a Gmail "On … wrote:" line', () => {
    const t = 'Sounds good, see you Tuesday.\n\nOn Mon, 8 Dec 2026 at 10:00, Asha <a@b.com> wrote:\n> Shall we meet?';
    expect(normalizeWhitespace(stripQuotedReplies(t))).toBe('Sounds good, see you Tuesday.');
  });
  it('handles the attribution wrapped over two lines', () => {
    const t = 'Yes.\nOn Mon, Dec 8, 2026 at 10:00 AM Asha Rao <asha@example.com>\nwrote:\n> old';
    expect(normalizeWhitespace(stripQuotedReplies(t))).toBe('Yes.');
  });
  it('cuts at an Outlook header block', () => {
    const t = 'Approved.\n________________________________\nFrom: Bob\nSent: Monday\nTo: Me\nSubject: RE: Leave\n\nOld text';
    expect(normalizeWhitespace(stripQuotedReplies(t))).toBe('Approved.');
  });
  it('cuts at -----Original Message-----', () => {
    expect(normalizeWhitespace(stripQuotedReplies('Ok\n-----Original Message-----\nold'))).toBe('Ok');
  });
  it('removes inline > lines', () => {
    expect(normalizeWhitespace(stripQuotedReplies('> q1\nanswer 1\n> q2\nanswer 2'))).toBe('answer 1\nanswer 2');
  });
  it('keeps the text if the email is only a quote', () => {
    expect(normalizeWhitespace(stripQuotedReplies('> only quoted'))).toBe('only quoted');
  });
  it('does not cut a sentence that merely starts with "On"', () => {
    const t = 'On Friday we have the review.\nPlease prepare slides.';
    expect(stripQuotedReplies(t)).toBe(t);
  });
});

describe('stripSignature', () => {
  it('cuts at the standard "-- " delimiter', () => {
    expect(stripSignature('Body text\nmore\n-- \nAsha\n+91 99999')).toBe('Body text\nmore');
  });
  it('cuts mobile footers', () => {
    expect(stripSignature('See you at 5.\n\nSent from my iPhone')).toBe('See you at 5.\n');
  });
  it('cuts a sign-off with a short tail', () => {
    const t = 'Hi,\nInterview is on 12 Dec at 3 PM.\nPlease confirm.\nBest regards,\nAsha Rao\nHR Manager\n+91 98765 43210';
    expect(stripSignature(t)).toBe('Hi,\nInterview is on 12 Dec at 3 PM.\nPlease confirm.');
  });
  it('keeps the tail if it contains a meeting link', () => {
    const t = 'Hi,\nLet us talk.\nnotes\nThanks,\nJoin: https://zoom.us/j/123?pwd=abc';
    expect(stripSignature(t)).toBe(t);
  });
  it('keeps a sign-off followed by a long tail', () => {
    const body = Array.from({ length: 12 }, (_, i) => `line ${i}`).join('\n');
    const t = `a\nb\nc\nThanks\n${body}`;
    expect(stripSignature(t)).toBe(t);
  });
});

describe('stripTrackingJunk', () => {
  it('removes zero-width characters and image placeholders', () => {
    expect(stripTrackingJunk('He\u200Bllo\uFEFF [image: Logo] world')).toBe('Hello  world');
  });
  it('shortens long tracking URLs to the domain but keeps meeting links', () => {
    const long = `https://click.mail.example.com/ls/click?upn=${'x'.repeat(80)}`;
    const zoom = `https://us02web.zoom.us/j/8123456789?pwd=${'y'.repeat(60)}`;
    const out = stripTrackingJunk(`Track ${long}\nJoin ${zoom}\nShort https://ex.com/a`);
    expect(out).toBe(`Track [link: click.mail.example.com]\nJoin ${zoom}\nShort https://ex.com/a`);
  });
  it('removes short unsubscribe / view-in-browser lines', () => {
    expect(stripTrackingJunk('Real content\nUnsubscribe | Manage preferences\nView this email in your browser')).toBe(
      'Real content',
    );
  });
});

describe('truncate', () => {
  it('returns short text unchanged', () => {
    expect(truncate('hello', 10)).toBe('hello');
  });
  it('never exceeds the limit and ends with the marker', () => {
    const text = 'word '.repeat(1000);
    const out = truncate(text, 2000);
    expect(out.length).toBeLessThanOrEqual(2000);
    expect(out.endsWith(TRUNCATION_MARK)).toBe(true);
    expect(out).not.toMatch(/wor …/); // cut on a word boundary
  });
});

describe('appendReaderMentions', () => {
  const list = ['Final shortlist:', ...Array.from({ length: 200 }, (_, i) => `${i + 1}. Student ${i} 23EE0${String(i).padStart(4, '0')}`)];
  list.push('201. Asha Rao 23EE09999 - Slot 10:30 AM');
  const full = list.join('\n');

  it('adds the lines mentioning the reader that were cut off', () => {
    const out = appendReaderMentions(full, truncate(full, 500), ['asha rao']);
    expect(out).toContain(READER_MENTIONS_HEADER);
    expect(out.endsWith('201. Asha Rao 23EE09999 - Slot 10:30 AM')).toBe(true);
  });
  it('changes nothing when not truncated, not mentioned, or no names', () => {
    expect(appendReaderMentions('short', 'short', ['asha'])).toBe('short');
    const cut = truncate(full, 500);
    expect(appendReaderMentions(full, cut, ['Nobody Here'])).toBe(cut);
    expect(appendReaderMentions(full, cut, [])).toBe(cut);
  });
  it('is wired into cleanEmailBody', () => {
    const out = cleanEmailBody({ plain: full, html: '', subject: 'Shortlist' }, { maxChars: 500, readerNames: ['23EE09999'] });
    expect(out).toContain('Slot 10:30 AM');
  });
});

describe('cleanEmailBody', () => {
  it('prefers usable plain text and cleans a reply end-to-end', () => {
    const plain =
      'Hi Unmil,\n\nYour interview is scheduled for Tuesday 16 Dec 2026 at 11:00 AM IST.\n' +
      'Join: https://meet.google.com/abc-defg-hij\n\nRegards,\nPriya\nTalent Team\n\n' +
      'On Mon, 8 Dec 2026 at 09:00, Me <me@x.com> wrote:\n> Any update?';
    const out = cleanEmailBody({ plain, html: '<p>ignored</p>', subject: 'Re: Interview' });
    expect(out).toBe(
      'Hi Unmil,\n\nYour interview is scheduled for Tuesday 16 Dec 2026 at 11:00 AM IST.\nJoin: https://meet.google.com/abc-defg-hij',
    );
  });
  it('falls back to HTML when plain is a "view in browser" stub', () => {
    const out = cleanEmailBody({
      plain: 'Your email client does not support HTML. View this email in your browser.',
      html: '<p>Bill of ₹1,200 due on 20 Dec.</p><blockquote>old thread</blockquote>',
      subject: 'Bill',
    });
    expect(out).toBe('Bill of ₹1,200 due on 20 Dec.');
  });
  it('keeps forwarded content', () => {
    const plain =
      'FYI\n\n---------- Forwarded message ---------\nFrom: Airline <noreply@air.example>\n' +
      'Date: Sun, 7 Dec 2026\nSubject: Booking confirmed\nTo: Me\n\n> Flight AI 101 departs 20 Dec 06:00 from BOM.';
    const out = cleanEmailBody({ plain, html: '', subject: 'Fwd: Booking confirmed' });
    expect(out).toContain('Flight AI 101 departs 20 Dec 06:00 from BOM.');
    expect(out).toContain('From: Airline');
  });
  it('truncates long mail to the limit', () => {
    const out = cleanEmailBody({ plain: 'lorem ipsum '.repeat(500), html: '', subject: 's' }, { maxChars: 300 });
    expect(out.length).toBeLessThanOrEqual(300);
  });
  it('returns empty string for an empty email', () => {
    expect(cleanEmailBody({ plain: '', html: '', subject: '' })).toBe('');
  });
});
