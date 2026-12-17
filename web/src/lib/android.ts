/** Hands this device's connection to the MailMind home-screen widget app (android/). */
import { encodeSetupFragment, type Connection } from '@mailmind/shared/client';

/** Must match applicationId in android/app/build.gradle.kts. */
export const ANDROID_WIDGET_PACKAGE = 'com.mailmind.widget';

/** Shown instead if the widget app isn't installed. */
const HELP_URL = 'https://github.com/unmilan17/mailmind/blob/main/docs/SETUP.md#part-6-android-widget-phase-6';

export function isAndroid(userAgent: string = navigator.userAgent): boolean {
  return /\bAndroid\b/i.test(userAgent);
}

/**
 * An Android intent link that opens only the MailMind widget app (named by package,
 * so no other app can receive the token) with the setup link pre-filled.
 */
export function widgetIntentUrl(conn: Connection): string {
  return (
    `intent://connect?${encodeSetupFragment(conn)}` +
    `#Intent;scheme=mailmindwidget;package=${ANDROID_WIDGET_PACKAGE};` +
    `S.browser_fallback_url=${encodeURIComponent(HELP_URL)};end`
  );
}

/** The Gmail app. */
export const GMAIL_PACKAGE = 'com.google.android.gm';

/**
 * Opens an email in the Gmail app. Gmail on Android can't open an email by its id
 * (it ignores mail.google.com links, so those open in a browser view), but it can
 * run a search. Web pages can't ask Gmail to search, so this goes through the
 * MailMind widget app, which does (android/…/OpenEmail.kt). Without that app the
 * phone opens the Gmail app; failing that, the email in the browser.
 */
export function openEmailIntentUrl(query: string | undefined, link: string): string {
  if (!query) return gmailAppIntentUrl(link);
  return (
    `intent://email?q=${encodeURIComponent(query)}&link=${encodeURIComponent(link)}` +
    `#Intent;scheme=mailmindwidget;package=${ANDROID_WIDGET_PACKAGE};` +
    `S.browser_fallback_url=${encodeURIComponent(link)};end`
  );
}

/** Opens the Gmail app at the inbox (or `fallbackUrl` without Gmail). */
export function gmailAppIntentUrl(fallbackUrl: string): string {
  return (
    `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;` +
    `package=${GMAIL_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`
  );
}
