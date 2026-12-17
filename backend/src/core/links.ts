/**
 * Links back to the original email. Pure: unit-tested in Node.
 */

/**
 * Opens the conversation in Gmail on the web, in the right account.
 * `authuser=<address>` picks the account even when several Google accounts are
 * signed in to the same browser (e.g. personal + college). Without an address
 * it falls back to the first signed-in account.
 */
export function gmailThreadLink(threadId: string, accountEmail?: string): string {
  const id = encodeURIComponent(threadId);
  return accountEmail
    ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(accountEmail)}#all/${id}`
    : `https://mail.google.com/mail/u/0/#all/${id}`;
}

/**
 * A Gmail search that finds this email: `from:<address> subject:"<words>"`.
 * The Gmail app on Android can't open an email by its id, but it can run a
 * search, so the phone opens this instead. `from` may be a whole From header.
 */
export function gmailSearchQuery(from: string, subject: string): string {
  const addr = (/<([^<>\s]+@[^<>\s]+)>/.exec(from) || /([^\s<>"()]+@[^\s<>"()]+)/.exec(from) || [])[1] || '';
  // Quotes would end the phrase early; a long subject still matches by its first words.
  const words = subject.replace(/["\s]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 12).join(' ');
  const parts: string[] = [];
  if (addr) parts.push(`from:${addr}`);
  if (words) parts.push(`subject:"${words}"`);
  return parts.join(' ');
}

/** The Gmail search for an event's source email, from the From/Subject lines MailMind wrote. */
export function sourceQuery(description: string): string {
  const from = (/^From: (.*)$/m.exec(description) || [])[1] || '';
  const subject = (/^Subject: (.*)$/m.exec(description) || [])[1] || '';
  return from || subject ? gmailSearchQuery(from, subject) : '';
}
