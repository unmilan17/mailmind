import { describe, expect, it } from 'vitest';
import { charsetOf, extractBodies, getHeader, type BodyDecoder, type MimePart } from '../src/core/mime';

// In production the decoder base64-decodes with Apps Script's Utilities (see gas/gmail.ts).
// Here body data is plain text with an "enc:" tag, so we can check the decoder was used.
const decode: BodyDecoder = (data) => String(data).replace(/^enc:/, '');
const b64 = (s: string) => `enc:${s}`;

describe('getHeader / charsetOf', () => {
  it('is case-insensitive and returns "" when missing', () => {
    const headers = [{ name: 'subject', value: 'Hi' }];
    expect(getHeader(headers, 'Subject')).toBe('Hi');
    expect(getHeader(headers, 'From')).toBe('');
    expect(getHeader(undefined, 'From')).toBe('');
  });
  it('reads the charset (default UTF-8)', () => {
    expect(charsetOf({ headers: [{ name: 'Content-Type', value: 'text/plain; charset="ISO-8859-1"' }] })).toBe('ISO-8859-1');
    expect(charsetOf({})).toBe('UTF-8');
  });
});

describe('extractBodies', () => {
  it('handles a single-part plain message', () => {
    const p: MimePart = { mimeType: 'text/plain', body: { data: b64('hello ₹') } };
    expect(extractBodies(p, decode)).toEqual({ plain: 'hello ₹', html: '', hasCalendarInvite: false });
  });

  it('walks nested multipart, skips attachments and flags invites', () => {
    const p: MimePart = {
      mimeType: 'multipart/mixed',
      parts: [
        {
          mimeType: 'multipart/alternative',
          parts: [
            { mimeType: 'text/plain', body: { data: b64('plain body') } },
            { mimeType: 'text/html', body: { data: b64('<p>html body</p>') } },
          ],
        },
        { mimeType: 'text/plain', filename: 'notes.txt', body: { attachmentId: 'a1', size: 10 } },
        { mimeType: 'text/calendar', body: { data: b64('BEGIN:VCALENDAR') } },
      ],
    };
    expect(extractBodies(p, decode)).toEqual({
      plain: 'plain body',
      html: '<p>html body</p>',
      hasCalendarInvite: true,
    });
  });

  it('returns empty bodies for a missing payload', () => {
    expect(extractBodies(undefined, decode)).toEqual({ plain: '', html: '', hasCalendarInvite: false });
  });
});
