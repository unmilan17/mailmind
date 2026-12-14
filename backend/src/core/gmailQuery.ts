/**
 * Builds Gmail search queries. Pure: unit-tested in Node.
 */
import type { GmailCategory } from '../config';

const CATEGORY_SEARCH: Record<GmailCategory, string> = {
  CATEGORY_PROMOTIONS: 'promotions',
  CATEGORY_SOCIAL: 'social',
  CATEGORY_UPDATES: 'updates',
  CATEGORY_FORUMS: 'forums',
};

/**
 * Gmail search syntax for a label name: lower-case, with spaces and slashes as hyphens.
 * "MailMind/Processed" → "mailmind-processed".
 */
export function labelSearchToken(labelName: string): string {
  return labelName.trim().toLowerCase().replace(/[\s/]+/g, '-');
}

export interface ScanQueryInput {
  baseQuery: string;
  processedLabel: string;
  skipCategories: GmailCategory[];
  /** Only messages received after this time (seconds since epoch). */
  afterEpochSec: number;
}

/** Query for "new mail MailMind has not handled yet". */
export function buildScanQuery(input: ScanQueryInput): string {
  const parts = [
    input.baseQuery.trim(),
    `-label:${labelSearchToken(input.processedLabel)}`,
    ...input.skipCategories.map((c) => `-category:${CATEGORY_SEARCH[c]}`),
    `after:${Math.floor(input.afterEpochSec)}`,
  ];
  return parts.filter(Boolean).join(' ');
}

/**
 * Query for forwarded mail that doesn't have the forwarded label yet, e.g.
 * `(deliveredto:"a@college.ac.in") -label:college`. Auto-forwarded mail keeps
 * the original Delivered-To header, which `deliveredto:` searches.
 * Returns '' when no forwarding addresses are configured.
 */
export function buildForwardedQuery(addresses: string[], label: string): string {
  const addrs = addresses.map((a) => a.trim()).filter((a) => /^[^@\s"]+@[^@\s"]+$/.test(a));
  if (!addrs.length || !label.trim()) return '';
  const any = addrs.map((a) => `deliveredto:"${a}"`).join(' OR ');
  return `(${any}) -label:${labelSearchToken(label)}`;
}
