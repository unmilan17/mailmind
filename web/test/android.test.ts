import { describe, expect, it } from 'vitest';
import { decodeSetupFragment } from '@mailmind/shared/client';
import { gmailAppIntentUrl, isAndroid, openEmailIntentUrl, widgetIntentUrl } from '../src/lib/android';

const conn = { url: 'https://script.google.com/macros/s/AKfycbx_0123456789abcdefghijklmnop/exec', token: 'a1b2c3d4'.repeat(8) };

describe('Android widget hand-off', () => {
  it('targets only the widget app and carries a valid setup link', () => {
    const url = widgetIntentUrl(conn);
    expect(url).toMatch(/^intent:\/\/connect\?connect=[A-Za-z0-9_-]+#Intent;scheme=mailmindwidget;package=com\.mailmind\.widget;S\.browser_fallback_url=https%3A%2F%2Fgithub\.com%2F[^;]+;end$/);
    const fragment = url.slice('intent://connect?'.length, url.indexOf('#Intent'));
    expect(decodeSetupFragment(fragment)).toEqual(conn);
  });

  it('detects Android', () => {
    expect(isAndroid('Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/140')).toBe(true);
    expect(isAndroid('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/140')).toBe(false);
  });
});

describe('gmailAppIntentUrl', () => {
  it('opens only the Gmail app, falling back to the email link', () => {
    const link = 'https://mail.google.com/mail/u/0/#all/18c2a';
    const url = gmailAppIntentUrl(link);
    expect(url.startsWith('intent:#Intent;')).toBe(true);
    expect(url).toContain('package=com.google.android.gm;');
    expect(url).toContain('category=android.intent.category.LAUNCHER;');
    expect(url).toContain(`S.browser_fallback_url=${encodeURIComponent(link)};end`);
  });
});

describe('openEmailIntentUrl', () => {
  const link = 'https://mail.google.com/mail/u/0/#all/18c2a';
  it('asks the widget app to search Gmail, falling back to the email link', () => {
    const url = openEmailIntentUrl('from:a@b.com subject:"Hi & bye"', link);
    expect(url.startsWith('intent://email?')).toBe(true);
    expect(url).toContain('scheme=mailmindwidget;package=com.mailmind.widget;');
    expect(url).toContain(`S.browser_fallback_url=${encodeURIComponent(link)};end`);
    const params = new URLSearchParams(url.slice('intent://email?'.length, url.indexOf('#')));
    expect(params.get('q')).toBe('from:a@b.com subject:"Hi & bye"');
    expect(params.get('link')).toBe(link);
  });
  it('opens the Gmail app directly when there is no search (older data)', () => {
    expect(openEmailIntentUrl(undefined, link)).toBe(gmailAppIntentUrl(link));
  });
});
