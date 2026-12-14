/**
 * Makes a value safe to write into a Google Sheet cell. Pure: unit-tested.
 *
 * Email subjects and senders are written to the MailMind Data sheet. A string
 * starting with = + - @ would be run as a FORMULA (e.g. "=IMPORTXML(…)" could
 * send data to a stranger's server), so such text gets a leading apostrophe,
 * which Sheets treats as "plain text" and doesn't display.
 */
export function sheetSafe(value: unknown): string | number | boolean {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const s = value === null || value === undefined ? '' : String(value);
  const capped = s.length > 45_000 ? s.slice(0, 45_000) : s; // cell limit is 50,000 chars
  return /^[=+\-@\t\r]/.test(capped) ? `'${capped}` : capped;
}
