/** Everything that talks to the Tauri shell (window, tray, browser). */
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { openUrl } from '@tauri-apps/plugin-opener';

export type Pin = 'none' | 'top' | 'desktop';
export interface Prefs {
  pin: Pin;
  seeThrough: boolean;
}

/** Opens a link in the default browser (only https links from MailMind). */
export function openInBrowser(url: string) {
  if (/^https:\/\//.test(url)) void openUrl(url);
}

export const hideWidget = () => void getCurrentWindow().hide();
export const dragWidget = () => void getCurrentWindow().startDragging();

export const getPrefs = () => invoke<Prefs>('get_prefs');
export const setPin = (pin: Pin) => invoke<Prefs>('set_pin', { pin });

/** Opens the full phone app in its own window. `setup` connects it the first time. */
export const openFullApp = (setup: string | null) => invoke<void>('open_full_app', { setup });

export const onPrefs = (cb: (p: Prefs) => void) => listen<Prefs>('prefs', (e) => cb(e.payload));
export const onRefresh = (cb: () => void) => listen('refresh', () => cb());
export const onDisconnect = (cb: () => void) => listen('disconnect', () => cb());
