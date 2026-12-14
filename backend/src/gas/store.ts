/**
 * "MailMind Data": a Google Sheet in your Drive with three tabs:
 *  - emails:      one row per handled email (gist, category, needs-action;
 *                 skipped mail too, with the skip reason) → summaries
 *  - suggestions: medium-confidence events waiting for approve/reject
 *  - cache:       saved digests and AI overviews (so reopening the app is free)
 * Open it any time to see exactly what MailMind stored.
 */
import { CONFIG } from '../config';
import { istLabel } from '../core/dates';
import { sheetSafe } from '../core/sheetSafe';
import type { StoredEmail } from '../core/summary';
import type { ExtractedEvent } from '../core/types';
import { PROP, getProp, setProp } from './props';

const EMAIL_COLUMNS = [
  'messageId', 'threadId', 'receivedAt', 'receivedMs', 'fromEmail', 'fromName', 'subject',
  'category', 'needsAction', 'action', 'gist', 'eventCount', 'link', 'processedAt',
] as const;

const SUGGESTION_COLUMNS = [
  'id', 'status', 'title', 'when', 'confidence', 'subject', 'link',
  'createdAt', 'decidedAt', 'calendarEventId', 'messageId', 'threadId', 'eventJson',
] as const;

const CACHE_COLUMNS = ['key', 'createdMs', 'value'] as const;

const TABS = { emails: EMAIL_COLUMNS, suggestions: SUGGESTION_COLUMNS, cache: CACHE_COLUMNS } as const;
type TabName = keyof typeof TABS;

let cachedBook: GoogleAppsScript.Spreadsheet.Spreadsheet | null = null;

function book(): GoogleAppsScript.Spreadsheet.Spreadsheet {
  const id = getProp(PROP.SHEET_ID);
  // Reuse the open spreadsheet only if it is still the one Script Properties points to.
  if (cachedBook && cachedBook.getId() === id) return cachedBook;
  if (id) {
    try {
      cachedBook = SpreadsheetApp.openById(id);
      return cachedBook;
    } catch {
      // Sheet deleted: create a new one below.
    }
  }
  const created = SpreadsheetApp.create(CONFIG.store.spreadsheetName);
  setProp(PROP.SHEET_ID, created.getId());
  cachedBook = created;
  return created;
}

/** True if the data sheet exists (never creates it). */
export function storeExists(): boolean {
  return !!getProp(PROP.SHEET_ID);
}

function tab(name: TabName): GoogleAppsScript.Spreadsheet.Sheet {
  const b = book();
  let sh = b.getSheetByName(name);
  if (!sh) {
    sh = b.insertSheet(name);
    const cols = TABS[name];
    sh.getRange(1, 1, 1, cols.length).setValues([[...cols]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Remove the empty default tab of a fresh spreadsheet.
    const blank = b.getSheetByName('Sheet1');
    if (blank && b.getSheets().length > 1 && blank.getLastRow() === 0) b.deleteSheet(blank);
  }
  return sh;
}

/** All data rows (without header) of a tab. */
function rows(sh: GoogleAppsScript.Spreadsheet.Sheet, width: number): unknown[][] {
  const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, width).getValues();
}

/** Ensures the sheet exists and returns its URL. */
export function ensureStore(): string {
  (Object.keys(TABS) as TabName[]).forEach(tab);
  return book().getUrl();
}

/** Values of column 1 (ids) in the last `n` rows. */
function recentIds(sh: GoogleAppsScript.Spreadsheet.Sheet, n = 3000): Set<string> {
  const last = sh.getLastRow();
  if (last < 2) return new Set();
  const from = Math.max(2, last - n + 1);
  return new Set(sh.getRange(from, 1, last - from + 1, 1).getValues().map((r) => String(r[0])));
}

// ------------------------------------------------------------------ emails

/** Appends handled emails, skipping ones already stored (safe on retries). */
export function saveEmailRecords(records: StoredEmail[]): void {
  if (!records.length) return;
  const sh = tab('emails');
  const seen = recentIds(sh);
  const now = istLabel(Date.now());
  const out = records
    .filter((r) => !seen.has(r.messageId))
    .map((r) =>
      [
        r.messageId, r.threadId, istLabel(r.receivedMs), r.receivedMs, r.fromEmail, r.fromName, r.subject,
        r.category, r.needsAction, r.action, r.gist, r.eventCount, r.link, now,
      ].map(sheetSafe),
    );
  if (out.length) sh.getRange(sh.getLastRow() + 1, 1, out.length, EMAIL_COLUMNS.length).setValues(out);
}

/** Stored emails received in [fromMs, toMs). */
export function listEmailRecords(fromMs: number, toMs: number): StoredEmail[] {
  return rows(tab('emails'), EMAIL_COLUMNS.length)
    .map(
      (r): StoredEmail => ({
        messageId: String(r[0]),
        threadId: String(r[1]),
        receivedMs: Number(r[3]),
        fromEmail: String(r[4]),
        fromName: String(r[5]),
        subject: String(r[6]),
        category: String(r[7]) as StoredEmail['category'],
        needsAction: r[8] === true || r[8] === 'TRUE' || r[8] === 'true',
        action: String(r[9]),
        gist: String(r[10]),
        eventCount: Number(r[11]) || 0,
        link: String(r[12]),
      }),
    )
    .filter((e) => e.receivedMs >= fromMs && e.receivedMs < toMs);
}

/** Deletes email rows older than the retention period (they're appended roughly in time order). */
export function pruneEmailRecords(olderThanMs: number): number {
  const sh = tab('emails');
  const all = rows(sh, 4);
  let n = 0;
  while (n < all.length && Number(all[n][3]) < olderThanMs) n++;
  if (n) sh.deleteRows(2, n);
  return n;
}

// ------------------------------------------------------------- suggestions

export interface Suggestion {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  title: string;
  when: string;
  confidence: number;
  subject: string;
  link: string;
  createdAt: string;
  decidedAt: string;
  calendarEventId: string;
  messageId: string;
  threadId: string;
  event: ExtractedEvent;
}

/** Adds a pending suggestion (ignored if that id was already suggested). */
export function saveSuggestion(s: Omit<Suggestion, 'status' | 'createdAt' | 'decidedAt' | 'calendarEventId'>): boolean {
  const sh = tab('suggestions');
  if (recentIds(sh).has(s.id)) return false;
  const row = [
    s.id, 'pending', s.title, s.when, s.confidence, s.subject, s.link,
    istLabel(Date.now()), '', '', s.messageId, s.threadId, JSON.stringify(s.event),
  ].map(sheetSafe);
  sh.getRange(sh.getLastRow() + 1, 1, 1, SUGGESTION_COLUMNS.length).setValues([row]);
  return true;
}

function rowToSuggestion(r: unknown[]): Suggestion | null {
  try {
    return {
      id: String(r[0]),
      status: String(r[1]) as Suggestion['status'],
      title: String(r[2]),
      when: String(r[3]),
      confidence: Number(r[4]),
      subject: String(r[5]),
      link: String(r[6]),
      createdAt: String(r[7]),
      decidedAt: String(r[8]),
      calendarEventId: String(r[9]),
      messageId: String(r[10]),
      threadId: String(r[11]),
      event: JSON.parse(String(r[12])) as ExtractedEvent,
    };
  } catch {
    return null;
  }
}

export function listSuggestions(status?: Suggestion['status']): Suggestion[] {
  if (!storeExists()) return [];
  return rows(tab('suggestions'), SUGGESTION_COLUMNS.length)
    .map(rowToSuggestion)
    .filter((s): s is Suggestion => !!s && (!status || s.status === status));
}

/** Marks a suggestion approved/rejected. */
export function markSuggestion(id: string, status: 'approved' | 'rejected', calendarEventId = ''): void {
  const sh = tab('suggestions');
  const ids = rows(sh, 1).map((r) => String(r[0]));
  const idx = ids.indexOf(id);
  if (idx < 0) throw new Error(`suggestion ${id} not found`);
  sh.getRange(idx + 2, 2).setValue(status);
  sh.getRange(idx + 2, 9, 1, 2).setValues([[istLabel(Date.now()), calendarEventId]]);
}

// ------------------------------------------------------------------- cache

/** Cached value for `key`, or null. Entries older than maxAgeMs are ignored. */
export function getCache(key: string, maxAgeMs = Infinity): string | null {
  if (!storeExists()) return null;
  const hit = rows(tab('cache'), 3).find((r) => String(r[0]) === key);
  if (!hit || Date.now() - Number(hit[1]) > maxAgeMs) return null;
  return String(hit[2]);
}

/** Stores (or replaces) a cache entry. Values too big for one cell are not cached. */
export function putCache(key: string, value: string): void {
  if (value.length > 45_000) return;
  const sh = tab('cache');
  const keys = rows(sh, 1).map((r) => String(r[0]));
  const idx = keys.indexOf(key);
  const row = [sheetSafe(key), Date.now(), sheetSafe(value)];
  if (idx >= 0) sh.getRange(idx + 2, 1, 1, 3).setValues([row]);
  else sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([row]);
}

/** Keeps only the newest `keep` cache rows. */
export function pruneCache(keep = CONFIG.store.maxCacheRows): number {
  const sh = tab('cache');
  const n = rows(sh, 1).length - keep;
  if (n > 0) sh.deleteRows(2, n);
  return Math.max(0, n);
}
