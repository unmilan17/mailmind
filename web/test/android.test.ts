import { describe, expect, it } from 'vitest';
import { decodeSetupFragment } from '@mailmind/shared/client';
import { isAndroid, widgetIntentUrl } from '../src/lib/android';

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
