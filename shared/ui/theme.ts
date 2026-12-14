/** Theme choice (Lacquer is the default) and the optional approval note. */
import type { ThemeName } from '../theme/tokens.ts';

export type ThemePref = ThemeName | 'system';
const THEME_KEY = 'mailmind.theme';
const SOUND_KEY = 'mailmind.sound';

export function getThemePref(): ThemePref {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'ivory' || v === 'system' ? v : 'lacquer';
}

export function resolveTheme(pref: ThemePref): ThemeName {
  if (pref !== 'system') return pref;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'ivory' : 'lacquer';
}

/** Applies the theme to <html> and keeps following the phone in "system" mode. */
export function applyTheme(pref: ThemePref = getThemePref()): void {
  localStorage.setItem(THEME_KEY, pref);
  const set = () => {
    const t = resolveTheme(pref);
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'ivory' ? '#F6F1E7' : '#0E0E10');
  };
  set();
  const mq = matchMedia('(prefers-color-scheme: light)');
  mq.onchange = pref === 'system' ? set : null;
}

export const getSoundOn = () => localStorage.getItem(SOUND_KEY) === 'on';
export const setSoundOn = (on: boolean) => localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');

/**
 * Signature element 5 (off by default): one soft piano-like note (A4) when an
 * event is approved. Synthesised with Web Audio, so there is no sound file.
 */
export function playApprovalNote(): void {
  if (!getSoundOn()) return;
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
    out.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    out.connect(ctx.destination);
    // Fundamental + two quiet harmonics, each decaying: a soft struck string.
    [
      [440, 1],
      [880, 0.35],
      [1320, 0.12],
    ].forEach(([f, g]) => {
      const o = ctx.createOscillator();
      const v = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      v.gain.value = g;
      o.connect(v).connect(out);
      o.start(now);
      o.stop(now + 1.7);
    });
    setTimeout(() => void ctx.close(), 2000);
  } catch {
    // No audio available: stay silent.
  }
}
