/**
 * Everything MailMind keeps on this device, in localStorage:
 *  - the connection (Web App URL + secret token), entered once on first launch;
 *  - the last answer of each screen, so the app opens instantly and works offline.
 * "Disconnect" removes all of it.
 */
import { decodeSetupFragment, type Connection } from '@mailmind/shared/client';

const CONN_KEY = 'mailmind.connection.v1';
const CACHE_PREFIX = 'mailmind.cache.v1.';

export function loadConnection(): Connection | null {
  try {
    const o = JSON.parse(localStorage.getItem(CONN_KEY) || 'null');
    return o && typeof o.url === 'string' && typeof o.token === 'string' ? o : null;
  } catch {
    return null;
  }
}

export function saveConnection(conn: Connection): void {
  localStorage.setItem(CONN_KEY, JSON.stringify({ url: conn.url.trim(), token: conn.token.trim() }));
  // Ask the browser not to evict our data under storage pressure (best effort).
  void navigator.storage?.persist?.().catch(() => undefined);
}

/** Forgets the token and every cached answer. */
export function clearDevice(): void {
  localStorage.removeItem(CONN_KEY);
  clearCache();
}

export function clearCache(): void {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(CACHE_PREFIX))
    .forEach((k) => localStorage.removeItem(k));
}

export interface Cached<T> {
  at: number;
  data: T;
}

export function readCache<T>(key: string): Cached<T> | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_PREFIX + key) || 'null');
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // Storage full: drop the cache rather than fail.
    clearCache();
  }
}

/**
 * If the page was opened from a setup link (…/#connect=…), returns that
 * connection and removes it from the address bar and history.
 */
export function takeSetupLink(): Connection | null {
  const conn = decodeSetupFragment(location.hash);
  if (location.hash.startsWith('#connect=')) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  return conn;
}
