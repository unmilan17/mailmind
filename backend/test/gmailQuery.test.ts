import { describe, expect, it } from 'vitest';
import { buildScanQuery, labelSearchToken } from '../src/core/gmailQuery';

describe('labelSearchToken', () => {
  it('converts nested labels and spaces to Gmail search syntax', () => {
    expect(labelSearchToken('MailMind/Processed')).toBe('mailmind-processed');
    expect(labelSearchToken(' My Label/Sub Label ')).toBe('my-label-sub-label');
  });
});

describe('buildScanQuery', () => {
  it('combines base query, dedupe label, categories and start time', () => {
    expect(
      buildScanQuery({
        baseQuery: '-in:sent -in:drafts',
        processedLabel: 'MailMind/Processed',
        skipCategories: ['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL'],
        afterEpochSec: 1765000000.9,
      }),
    ).toBe('-in:sent -in:drafts -label:mailmind-processed -category:promotions -category:social after:1765000000');
  });
  it('works with an empty base query and no categories', () => {
    expect(
      buildScanQuery({ baseQuery: '  ', processedLabel: 'X', skipCategories: [], afterEpochSec: 5 }),
    ).toBe('-label:x after:5');
  });
});
