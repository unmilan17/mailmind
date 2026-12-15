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
