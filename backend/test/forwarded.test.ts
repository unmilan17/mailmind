import { describe, expect, it } from 'vitest';
import { isForwardedFrom } from '../src/core/forwarded';
import { buildForwardedQuery } from '../src/core/gmailQuery';
import { mergeSettings } from '../src/core/settings';
import { DEFAULT_SETTINGS } from '../src/config';

const COLLEGE = '23ee00000@college.ac.in';

describe('isForwardedFrom', () => {
  it('matches the original Delivered-To or X-Forwarded-For, any case', () => {
    expect(isForwardedFrom({ deliveredTo: ['me@gmail.com', '23EE00000@College.ac.in'], xForwardedFor: '' }, [COLLEGE])).toBe(true);
    expect(isForwardedFrom({ deliveredTo: [], xForwardedFor: `${COLLEGE} me@gmail.com` }, [COLLEGE])).toBe(true);
    expect(isForwardedFrom({ deliveredTo: [], xForwardedFor: `<${COLLEGE}>` }, [COLLEGE])).toBe(true);
  });
  it('does not match lookalikes or anything when unset', () => {
    expect(isForwardedFrom({ deliveredTo: ['x23ee00000@college.ac.in'], xForwardedFor: '' }, [COLLEGE])).toBe(false);
    expect(isForwardedFrom({ deliveredTo: ['23ee00000@college.ac.in.evil.com'], xForwardedFor: '' }, [COLLEGE])).toBe(false);
    expect(isForwardedFrom({ deliveredTo: [COLLEGE], xForwardedFor: '' }, [])).toBe(false);
  });
});

describe('buildForwardedQuery', () => {
  it('searches deliveredto: and excludes mail already labelled', () => {
    expect(buildForwardedQuery([COLLEGE], 'College')).toBe(`(deliveredto:"${COLLEGE}") -label:college`);
    expect(buildForwardedQuery([COLLEGE, 'b@x.in'], 'College Mail')).toBe(`(deliveredto:"${COLLEGE}" OR deliveredto:"b@x.in") -label:college-mail`);
  });
  it('is empty when nothing usable is configured', () => {
    expect(buildForwardedQuery([], 'College')).toBe('');
    expect(buildForwardedQuery(['not an address'], 'College')).toBe('');
  });
});

describe('forwarded settings', () => {
  it('keeps valid addresses and safe label names only', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, JSON.stringify({ forwardedFrom: [` ${COLLEGE.toUpperCase()} `, 'nope'], forwardedLabel: 'MailMind/Processed' }));
    expect(s.forwardedFrom).toEqual([COLLEGE]);
    expect(s.forwardedLabel).toBe('College');
    expect(mergeSettings(DEFAULT_SETTINGS, '{"forwardedLabel":" IIT BBS "}').forwardedLabel).toBe('IIT BBS');
  });
});
