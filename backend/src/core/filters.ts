/**
 * Decides which emails MailMind skips (promotions/social, newsletters, blocklist).
 * Pure: unit-tested in Node.
 */
import type { Settings } from '../config';
import type { EmailMessage, SkipReason } from './types';

/** Parses `"Asha Rao" <Asha@Example.com>` → { name: 'Asha Rao', email: 'asha@example.com' }. */
export function parseAddress(raw: string): { name: string; email: string } {
  const value = (raw || '').trim();
  const angle = /^(.*?)<([^<>]+)>\s*$/.exec(value);
  if (angle) {
    const name = angle[1].trim().replace(/^"(.*)"$/, '$1').trim();
    return { name, email: angle[2].trim().toLowerCase() };
  }
  const bare = /[^\s<>"]+@[^\s<>"]+/.exec(value);
  return { name: '', email: bare ? bare[0].toLowerCase() : value.toLowerCase() };
}

/**
 * Returns the list entry that matches `email`, or null.
 * Entries: full address ("bob@x.com"), "@x.com" or "x.com" (domain + its subdomains).
 */
export function matchSender(email: string, list: string[]): string | null {
  const addr = email.trim().toLowerCase();
  const at = addr.lastIndexOf('@');
  const domain = at >= 0 ? addr.slice(at + 1) : '';
  for (const rawEntry of list) {
    const entry = rawEntry.trim().toLowerCase();
    if (!entry) continue;
    if (entry.includes('@') && !entry.startsWith('@')) {
      if (entry === addr) return rawEntry;
      continue;
    }
    const d = entry.replace(/^@/, '');
    if (domain && (domain === d || domain.endsWith(`.${d}`))) return rawEntry;
  }
  return null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** First keyword found as a whole word/phrase in `text` (case-insensitive), or null. */
export function findKeyword(text: string, keywords: string[]): string | null {
  for (const k of keywords) {
    const kw = k.trim();
    if (kw && new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(kw)}($|[^\\p{L}\\p{N}])`, 'iu').test(text)) {
      return kw;
    }
  }
  return null;
}

/** Returns why the email should be skipped, or null if MailMind should process it. */
export function evaluateEmail(email: EmailMessage, settings: Settings): SkipReason | null {
  if (matchSender(email.fromEmail, settings.senderAllowlist)) return null;

  const blocked = matchSender(email.fromEmail, settings.senderBlocklist);
  if (blocked) return { code: 'blocklist', detail: `sender matches blocklist entry "${blocked}"` };

  const category = settings.skipCategories.find((c) => email.labelIds.includes(c));
  if (category) return { code: 'category', detail: category.replace('CATEGORY_', '').toLowerCase() };

  if (settings.skipNewsletters && email.headers.listUnsubscribe && !isGroupMailingList(email)) {
    const rescue = findKeyword(email.subject, settings.newsletterRescueKeywords);
    if (!rescue) {
      const list = email.headers.listId ? ` (list ${email.headers.listId.replace(/[<>]/g, '').trim()})` : '';
      return { code: 'newsletter', detail: `has List-Unsubscribe header${list}` };
    }
  }
  return null;
}

/**
 * Google Groups lists (college, club and team lists) add an unsubscribe header
 * too, but they carry real announcements from people, not marketing.
 */
export function isGroupMailingList(email: EmailMessage): boolean {
  const h = `${email.headers.listUnsubscribe} ${email.headers.listId}`.toLowerCase();
  return /groups\.google\.com|googlegroups\.com/.test(h);
}
