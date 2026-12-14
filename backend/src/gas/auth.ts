/**
 * The Web App's secret token, kept in Script Properties (never in code or git).
 */
import { CONFIG } from '../config';
import { MIN_TOKEN_LENGTH } from '../core/auth';
import { getProp, setProp } from './props';

/** The current token, or null if the API hasn't been set up yet. */
export function getApiToken(): string | null {
  const t = getProp(CONFIG.api.tokenProperty);
  return t && t.length >= MIN_TOKEN_LENGTH ? t : null;
}

/** 64 random hex characters (two random UUIDs ≈ 244 random bits). */
function newToken(): string {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
}

/** Creates the token if missing. Returns true if a new one was created. */
export function ensureApiToken(): boolean {
  if (getApiToken()) return false;
  setProp(CONFIG.api.tokenProperty, newToken());
  return true;
}

/** Replaces the token. Every app must then be given the new one. */
export function rotateApiToken(): void {
  setProp(CONFIG.api.tokenProperty, newToken());
}
