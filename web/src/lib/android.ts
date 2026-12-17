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
 * Opens the Gmail app, as if from its icon. Gmail on Android has no way for other
 * apps to open one email (mail.google.com links open a browser view; its search
 * and conversation links close or show a black screen), so this is the closest.
 * Without Gmail installed, the phone opens `fallbackUrl` (the email on the web).
 */
export function gmailAppIntentUrl(fallbackUrl: string): string {
  return (
    `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;` +
    `package=${GMAIL_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`
  );
}
