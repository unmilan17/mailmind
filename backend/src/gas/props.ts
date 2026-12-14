/**
 * Script Properties: the backend's small key-value store (limit ~9 KB per value).
 * Secrets (API key, app token) and runtime state live here, never in code.
 */
import { DEFAULT_SETTINGS, type Settings } from '../config';
import { mergeSettings } from '../core/settings';

export const PROP = {
  /** Epoch seconds: only mail received after this is scanned. */
  START_EPOCH: 'MM_START_EPOCH',
  /** JSON overrides for DEFAULT_SETTINGS (written by the app's Settings screen). */
  SETTINGS: 'MM_SETTINGS',
  /** JSON map job name → RunStatus. */
  RUN_STATUS: 'MM_RUN_STATUS',
  /** Address of the mailbox this script reads (from the Gmail profile). */
  ACCOUNT_EMAIL: 'MM_ACCOUNT_EMAIL',
  /** Id of the "MailMind" Google Calendar. */
  CALENDAR_ID: 'MM_CALENDAR_ID',
  /** Id of the "MailMind Data" spreadsheet. */
  SHEET_ID: 'MM_SHEET_ID',
} as const;

const store = () => PropertiesService.getScriptProperties();

export function getProp(key: string): string | null {
  return store().getProperty(key);
}

export function setProp(key: string, value: string): void {
  store().setProperty(key, value);
}

export function getJson<T>(key: string, fallback: T): T {
  const raw = getProp(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setJson(key: string, value: unknown): void {
  setProp(key, JSON.stringify(value));
}

/** Current settings = defaults from config.ts + any saved overrides. */
export function getSettings(): Settings {
  return mergeSettings(DEFAULT_SETTINGS, getProp(PROP.SETTINGS));
}

/** Saves a partial settings change (merged over existing overrides). */
export function saveSettingsOverride(patch: Partial<Settings>): Settings {
  const current = getJson<Record<string, unknown>>(PROP.SETTINGS, {});
  setJson(PROP.SETTINGS, { ...current, ...patch });
  return getSettings();
}
