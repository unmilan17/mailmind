import { describe, expect, it } from 'vitest';
import { ApiError, callApi, decodeSetupFragment, encodeSetupFragment, isPageVisitAnswer, isValidWebAppUrl, isWidgetData } from '@mailmind/shared/client';

const URL = 'https://script.google.com/macros/s/AKfycbx_0123456789abcdefghijklmnop/exec';
const TOKEN = 'a1b2c3d4'.repeat(8);

describe('setup links', () => {
  it('round-trips a connection through the URL fragment', () => {
    const frag = encodeSetupFragment({ url: URL, token: TOKEN });
    expect(frag).toMatch(/^connect=[A-Za-z0-9_-]+$/);
    expect(decodeSetupFragment(`#${frag}`)).toEqual({ url: URL, token: TOKEN });
  });
  it('rejects links to anything but an Apps Script Web App', () => {
    const evil = encodeSetupFragment({ url: 'https://evil.example/exec', token: TOKEN });
    expect(decodeSetupFragment(evil)).toBeNull();
    expect(decodeSetupFragment('#connect=%%%')).toBeNull();
    expect(decodeSetupFragment('#/today')).toBeNull();
  });
  it('validates Web App URLs', () => {
    expect(isValidWebAppUrl(URL)).toBe(true);
    expect(isValidWebAppUrl('https://script.google.com/a/macros/college.ac.in/s/AKfycbx_0123456789abcdefghij/exec')).toBe(true);
    expect(isValidWebAppUrl(URL.replace('/exec', '/dev'))).toBe(false);
    expect(isValidWebAppUrl('http://script.google.com/macros/s/AKfycbx_0123456789abcdefghij/exec')).toBe(false);
  });
});

describe('callApi', () => {
  const fakeFetch = (body: string, seen: { init?: RequestInit } = {}) =>
    (async (_url: string, init: RequestInit) => {
      seen.init = init;
      return new Response(body, { status: 200 });
    }) as unknown as typeof fetch;

  it('sends the token in a text/plain body and returns data', async () => {
    const seen: { init?: RequestInit } = {};
    const data = await callApi({ url: URL, token: TOKEN }, 'events', { days: 14 }, { fetchImpl: fakeFetch('{"ok":true,"data":[]}', seen) });
    expect(data).toEqual([]);
    expect((seen.init!.headers as Record<string, string>)['Content-Type']).toMatch(/^text\/plain/);
    expect(JSON.parse(String(seen.init!.body))).toEqual({ days: 14, action: 'events', token: TOKEN });
  });
  it('turns server errors, HTML pages and network failures into ApiError codes', async () => {
    const conn = { url: URL, token: TOKEN };
    await expect(callApi(conn, 'status', {}, { fetchImpl: fakeFetch('{"ok":false,"code":"unauthorized","error":"no"}') })).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(callApi(conn, 'status', {}, { fetchImpl: fakeFetch('<html>Sign in</html>') })).rejects.toMatchObject({ code: 'bad_response' });
    const down = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(callApi(conn, 'status', {}, { fetchImpl: down })).rejects.toBeInstanceOf(ApiError);
    await expect(callApi(conn, 'status', {}, { fetchImpl: down })).rejects.toMatchObject({ code: 'network' });
  });
});

describe('stray page-visit answers', () => {
  const conn = { url: URL, token: TOKEN };
  const reply = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  const pageVisit = { app: 'MailMind', message: 'API is running. Apps use POST with a token.' };
  const widget = { next: [], needsAction: [], unreadImportant: 0, suggestionsCount: 0, lastRunOk: true, generatedIso: '' };

  it('asks again and returns the real answer', async () => {
    let calls = 0;
    const fetchImpl = (async () => (++calls === 1 ? reply(pageVisit) : reply(widget))) as typeof fetch;
    await expect(callApi(conn, 'widget', {}, { fetchImpl })).resolves.toEqual(widget);
    expect(calls).toBe(2);
  });

  it('never passes the page-visit answer on as data', async () => {
    const fetchImpl = (async () => reply(pageVisit)) as typeof fetch;
    await expect(callApi(conn, 'widget', {}, { fetchImpl })).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('recognises widget data', () => {
    expect(isWidgetData(widget)).toBe(true);
    expect(isWidgetData(pageVisit)).toBe(false);
    expect(isPageVisitAnswer(pageVisit)).toBe(true);
    expect(isPageVisitAnswer(widget)).toBe(false);
  });
});
