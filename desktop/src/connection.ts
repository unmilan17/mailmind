/** The widget's own connection (URL + token), kept only on this PC. */
import { decodeSetupFragment, isPlausibleToken, isValidWebAppUrl, type Connection } from '@mailmind/shared/client';

const KEY = 'mailmind.connection.v1';
const FULL_APP_KEY = 'mailmind.fullAppConnected';

export function loadConnection(): Connection | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null') as Connection | null;
    return c && isValidWebAppUrl(c.url) && isPlausibleToken(c.token) ? c : null;
  } catch {
    return null;
  }
}

export function saveConnection(c: Connection) {
  localStorage.setItem(KEY, JSON.stringify(c));
}

export function forgetConnection() {
  localStorage.clear();
}

/** The full app window gets the setup link only the first time. */
export const fullAppConnected = () => localStorage.getItem(FULL_APP_KEY) === '1';
export const markFullAppConnected = () => localStorage.setItem(FULL_APP_KEY, '1');

/**
 * What was pasted into the first box: a setup link
 * (from `npm run api -- link --show-link`) or a plain Web App URL.
 */
export function parseFirstBox(text: string): { conn: Connection } | { url: string } {
  const t = text.trim();
  const i = t.indexOf('#connect=');
  if (i >= 0) {
    const conn = decodeSetupFragment(t.slice(i));
    if (conn) return { conn };
  }
  return { url: t };
}
