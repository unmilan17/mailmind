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
