/**
 * End-to-end test of the Apps Script jobs against in-memory fakes of Gmail,
 * Calendar, Sheets, UrlFetchApp (Gemini) and the other Apps Script services.
 * Catches wiring bugs that unit tests can't (wrong ids, labels, payloads).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runProcessNewMail } from '../src/jobs/processMail';
import { approveSuggestion } from '../src/jobs/suggestions';
import { handleApiRequest } from '../src/jobs/api';
import { runDailyDigest } from '../src/jobs/summaries';
import { runDryRunLast20, runGoLive, runLabelForwardedMail, runSetupApi } from '../src/jobs/tools';

const NOW = Date.UTC(2026, 11, 9, 9, 0); // Wed 2026-12-09 14:30 IST
const g = globalThis as any;

// --------------------------------------------------------------------- fakes
interface FakeMsg { id: string; labels: string[]; subject: string; from: string; body: string; date: number; headers?: { name: string; value: string }[] }

function makeWorld() {
  const props = new Map<string, string>();
  const labels: { id: string; name: string }[] = [];
  const msgs: FakeMsg[] = [
    { id: 'm1', labels: ['INBOX'], subject: 'Interview: Round 2', from: 'HR <hr@acme.com>', date: NOW - 3600_000,
      body: 'Hi, your round 2 interview is next Wednesday 16 Dec at 11:00 AM IST. Join https://meet.google.com/abc-defg-hij' },
    { id: 'm2', labels: ['INBOX', 'CATEGORY_PROMOTIONS'], subject: '50% off', from: 'Shop <deals@shop.com>', date: NOW - 7200_000,
      body: 'Sale!' },
    { id: 'm3', labels: ['INBOX'], subject: 'Your electricity bill', from: 'TPCODL <bills@tp.com>', date: NOW - 9000_000,
      body: 'Amount Rs 1,240 due by 20 Dec 2026.' },
    { id: 'm4', labels: ['INBOX'], subject: 'Weekly digest', from: 'News <news@blog.com>', date: NOW - 10_000_000,
      body: 'Top stories', headers: [{ name: 'List-Unsubscribe', value: '<mailto:u@blog.com>' }] },
  ];
  const events: any[] = [];
  const calendars: any[] = [];
  const fetches: { url: string; params: any }[] = [];
  const triggers: string[] = [];
  const logs: string[] = [];
  const busyModels = new Set<string>();

  let aiReply: any = {
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ results: [
      { email_id: 'm1', gist: 'Acme: round 2 interview', category: 'Work', needs_action: true, action: 'Attend Wed 11:00',
        events: [{ is_event: true, title: 'Interview with Acme (Round 2)', start_iso: '2026-12-16T11:00:00+05:30', end_iso: '',
          all_day: false, location: '', meeting_link: 'https://meet.google.com/abc-defg-hij', confidence: 0.95, committed: true,
          category: 'interview', source_summary: 'Round 2 interview with Acme.' }] },
      { email_id: 'm3', gist: 'Electricity bill ₹1,240 due 20 Dec', category: 'Finance', needs_action: true, action: 'Pay by 20 Dec',
        events: [{ is_event: true, title: 'Electricity bill due ₹1,240', start_iso: '2026-12-20', end_iso: '2026-12-20',
          all_day: true, location: '', meeting_link: '', confidence: 0.7, committed: true, category: 'bill_due', source_summary: 'Bill due.' }] },
    ] }) }] }],
  };

  const hasLabelToken = (m: FakeMsg, token: string) =>
    m.labels.some((id) => labels.find((l) => l.id === id)?.name.toLowerCase().replace(/[\s/]+/g, '-') === token);

  g.PropertiesService = { getScriptProperties: () => ({
    getProperty: (k: string) => props.get(k) ?? null,
    setProperty: (k: string, v: string) => { props.set(k, v); },
  }) };
  g.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
  g.Utilities = {
    base64DecodeWebSafe: (s: string) => [...s.replace(/=+$/, '')].map((c) => c.charCodeAt(0)),
    newBlob: (bytes: number[]) => ({ getDataAsString: () => String.fromCharCode(...bytes) }),
    sleep: () => {},
    getUuid: (() => { let n = 0; return () => `0000000${++n}-1111-4222-8333-${'4'.repeat(12)}`.slice(-36); })(),
    DigestAlgorithm: { MD5: 'MD5' },
    Charset: { UTF_8: 'UTF-8' },
    computeDigest: (_alg: string, text: string) => {
      let h = 5381;
      for (const ch of text) h = ((h * 33) ^ ch.charCodeAt(0)) | 0;
      return [h & 255, (h >> 8) & 255, (h >> 16) & 255, (h >> 24) & 255].map((b) => (b > 127 ? b - 256 : b));
    },
  };
  g.Gmail = { Users: {
    getProfile: () => ({ emailAddress: 'me@gmail.com' }),
    Labels: {
      list: () => ({ labels }),
      create: (l: any) => { const n = { id: `L${labels.length + 1}`, name: l.name }; labels.push(n); return n; },
    },
    Messages: {
      list: (_u: string, o: any) => {
        let list = msgs;
        if (o.labelIds) list = list.filter((m) => o.labelIds.every((id: string) => m.labels.includes(id)));
        if (o.q) {
          const excl = /-label:(\S+)/.exec(o.q);
          if (excl) list = list.filter((m) => !hasLabelToken(m, excl[1]));
          if (o.q.includes('-category:promotions')) list = list.filter((m) => !m.labels.includes('CATEGORY_PROMOTIONS'));
          const to = [...o.q.matchAll(/deliveredto:"([^"]+)"/g)].map((x: RegExpMatchArray) => x[1]);
          if (to.length) list = list.filter((m) => (m.headers || []).some((h) => h.name === 'Delivered-To' && to.includes(h.value)));
        }
        return { messages: list.slice(0, o.maxResults).map((m) => ({ id: m.id })) };
      },
      get: (_u: string, id: string) => {
        const m = msgs.find((x) => x.id === id)!;
        return { id, threadId: `t-${id}`, internalDate: String(m.date), labelIds: m.labels, snippet: '',
          payload: { mimeType: 'text/plain', headers: [{ name: 'From', value: m.from }, { name: 'Subject', value: m.subject }, ...(m.headers || [])],
            body: { data: m.body } } };
      },
      batchModify: (req: any) => {
        for (const id of req.ids) {
          const m = msgs.find((x) => x.id === id)!;
          (req.addLabelIds || []).forEach((l: string) => m.labels.includes(l) || m.labels.push(l));
          m.labels = m.labels.filter((l) => !(req.removeLabelIds || []).includes(l));
        }
      },
    },
  } };
  const evStart = (e: any) => Date.parse(e.start.dateTime || `${e.start.date}T00:00:00+05:30`);
  const evEnd = (e: any) => Date.parse(e.end.dateTime || `${e.end.date}T00:00:00+05:30`);
  g.Calendar = {
    Calendars: {
      get: (id: string) => { const c = calendars.find((x) => x.id === id); if (!c) throw new Error('404'); return c; },
      insert: (c: any) => { const n = { ...c, id: `cal${calendars.length + 1}` }; calendars.push(n); return n; },
    },
    CalendarList: { list: () => ({ items: calendars.map((c) => ({ ...c, accessRole: 'owner' })) }) },
    Events: {
      list: (_cal: string, o: any) => {
        if (o.privateExtendedProperty) {
          const v = o.privateExtendedProperty.split('=')[1];
          return { items: events.filter((e) => e.extendedProperties.private.mmMessageId === v) };
        }
        const min = Date.parse(o.timeMin);
        const max = Date.parse(o.timeMax);
        const items = events.filter((e) => evStart(e) < max && evEnd(e) > min);
        if (o.orderBy === 'startTime') items.sort((a, b) => evStart(a) - evStart(b));
        return { items: items.slice(0, o.maxResults || 250) };
      },
      insert: (e: any, cal: string) => { const n = { ...e, id: `ev${events.length + 1}`, htmlLink: `https://cal/${cal}` }; events.push(n); return n; },
    },
  };
  g.UrlFetchApp = { fetch: (url: string, params: any) => {
    fetches.push({ url, params });
    if (busyModels.has(JSON.parse(params.payload).model)) {
      return { getResponseCode: () => 503, getContentText: () => '{"error":{"code":"service_unavailable"}}', getHeaders: () => ({}) };
    }
    const isOverview = String(JSON.parse(params.payload).system_instruction).includes('email briefing');
    const reply = isOverview
      ? { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"overview":"Interview Wed 11:00; pay the ₹1,240 bill by 20 Dec."}' }] }] }
      : aiReply;
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(reply), getHeaders: () => ({}) };
  } };
  g.SpreadsheetApp = makeSheets();
  g.ScriptApp = {
    getProjectTriggers: () => triggers.map((h) => ({ getHandlerFunction: () => h, getEventType: () => 'CLOCK' })),
    deleteTrigger: (t: any) => triggers.splice(triggers.indexOf(t.getHandlerFunction()), 1),
    // Any builder chain (.timeBased().atHour(8)….create()) ends by registering the handler.
    newTrigger: (h: string) => {
      const b: any = new Proxy({}, { get: (_t, k) => (k === 'create' ? () => triggers.push(h) : () => b) });
      return b;
    },
  };
  const capture = (...a: unknown[]) => logs.push(a.join(' '));
  vi.spyOn(console, 'log').mockImplementation(capture);
  vi.spyOn(console, 'warn').mockImplementation(capture);
  vi.spyOn(console, 'error').mockImplementation(capture);

  props.set('GEMINI_API_KEY', 'test-key');
  props.set('MM_START_EPOCH', String(Math.floor((NOW - 86_400_000) / 1000)));

  return { props, msgs, labels, busyModels, events, calendars, fetches, triggers, logs, setAiReply: (r: any) => { aiReply = r; } };
}

function makeSheets() {
  const books: any[] = [];
  const makeSheet = (name: string) => {
    const rows: any[][] = [];
    const sheet = {
      name, rows,
      getLastRow: () => rows.length,
      setFrozenRows: () => {},
      deleteRows: (start: number, n: number) => { rows.splice(start - 1, n); },
      getRange: (r: number, c: number, nr = 1, nc = 1) => ({
        setValues(v: any[][]) { v.forEach((row, i) => row.forEach((x, j) => { (rows[r - 1 + i] ||= [])[c - 1 + j] = x; })); return this; },
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')),
        setValue: (x: any) => { (rows[r - 1] ||= [])[c - 1] = x; },
        setFontWeight() { return this; },
      }),
    };
    return sheet;
  };
  const makeBook = (id: string) => {
    const sheets = [makeSheet('Sheet1')];
    return {
      sheets,
      getId: () => id,
      getUrl: () => `https://sheets/${id}`,
      getSheets: () => sheets,
      getSheetByName: (n: string) => sheets.find((s) => s.name === n) || null,
      insertSheet: (n: string) => { const s = makeSheet(n); sheets.push(s); return s; },
      deleteSheet: (s: any) => sheets.splice(sheets.indexOf(s), 1),
    };
  };
  return {
    books,
    create: () => { const b = makeBook(`book${books.length + 1}`); books.push(b); return b; },
    openById: (id: string) => { const b = books.find((x) => x.getId() === id); if (!b) throw new Error('404'); return b; },
  };
}

// --------------------------------------------------------------------- tests
let w: ReturnType<typeof makeWorld>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  w = makeWorld();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('dryRunLast20', () => {
  it('analyses mail and writes nothing', () => {
    runDryRunLast20();
    const log = w.logs.join('\n');
    expect(log).toContain('SKIP (category: promotions)');
    expect(log).toContain('"Interview with Acme (Round 2)" Wed 2026-12-16 11:00–12:00 IST [interview] +link → WOULD CREATE');
    expect(log).toContain('"Electricity bill due ₹1,240" 2026-12-20 (all day) [bill_due] → WOULD SUGGEST');
    expect(log).toContain('⚑ ACTION: Pay by 20 Dec');
    expect(w.events).toHaveLength(0);
    expect(w.calendars).toHaveLength(0);
    expect(g.SpreadsheetApp.books).toHaveLength(0);
    expect(w.msgs.every((m) => !m.labels.some((l) => l.startsWith('L') && l !== 'L1'))).toBe(true);
    expect(w.fetches).toHaveLength(1); // 2 emails → one batched AI call
  });

  it('sends a well-formed Gemini Interactions request', () => {
    runDryRunLast20();
    const { url, params } = w.fetches[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(params.headers['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(params.payload);
    expect(body).toMatchObject({ model: 'gemini-3.5-flash-lite', store: false, generation_config: { thinking_level: 'minimal' } });
    expect(body.response_format.schema.required).toEqual(['results']);
    expect(body.input).toContain('<email id="m1">');
    expect(body.input).not.toContain('<email id="m2">'); // skipped mail never reaches the AI
  });

  it('retries once on invalid JSON, then reports the failure', () => {
    w.setAiReply({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'sorry, no JSON' }] }] });
    runDryRunLast20();
    expect(w.fetches).toHaveLength(2);
    expect(w.logs.join('\n')).toContain('AI returned no result');
  });
});

describe('goLive + processNewMail', () => {
  it('creates the event, the suggestion, the sheet rows and labels; a re-run adds nothing', () => {
    runGoLive();
    expect(w.triggers).toEqual(['processNewMail', 'dailyDigest']);
    expect(w.calendars.map((c) => c.summary)).toEqual(['MailMind']);
    expect(JSON.parse(w.props.get('MM_SETTINGS')!).dryRun).toBe(false);

    runProcessNewMail();
    expect(w.events).toHaveLength(1);
    const ev = w.events[0];
    expect(ev.summary).toBe('Interview with Acme (Round 2)');
    expect(ev.start).toEqual({ dateTime: '2026-12-16T11:00:00+05:30', timeZone: 'Asia/Kolkata' });
    expect(ev.end.dateTime).toBe('2026-12-16T12:00:00+05:30');
    expect(ev.extendedProperties.private.mmMessageId).toBe('m1');
    expect(ev.reminders.overrides.map((r: any) => r.minutes)).toEqual([1440, 60]);
    expect(ev.description).toContain('Open email: https://mail.google.com/mail/?authuser=me%40gmail.com#all/t-m1');
    expect(ev.location).toBe('https://meet.google.com/abc-defg-hij');

    const book = g.SpreadsheetApp.books[0];
    const emails = book.getSheetByName('emails').rows;
    const suggestions = book.getSheetByName('suggestions').rows;
    expect(book.getSheetByName('Sheet1')).toBeNull();
    expect(emails.slice(1).map((r: any[]) => [r[0], r[7]])).toEqual([['m4', 'Skipped'], ['m1', 'Work'], ['m3', 'Finance']]);
    expect(suggestions.slice(1).map((r: any[]) => [r[0], r[1], r[3]])).toEqual([['m3-0', 'pending', '2026-12-20 (all day)']]);

    // All three (including the skipped promo, if it were fetched) are labeled processed.
    const processed = w.msgs.filter((m) => m.labels.some((l) => l !== 'INBOX' && l.startsWith('L')));
    expect(processed.map((m) => m.id).sort()).toEqual(['m1', 'm3', 'm4']);

    // Second run: nothing new, nothing created.
    w.fetches.length = 0;
    runProcessNewMail();
    expect(w.fetches).toHaveLength(0);
    expect(w.events).toHaveLength(1);

    // Even if the label is removed, the calendar dedupe stops a second copy.
    w.msgs.forEach((m) => { m.labels = m.labels.filter((l) => !l.startsWith('L')); });
    runProcessNewMail();
    expect(w.events).toHaveLength(1);
    expect(w.logs.join('\n')).toContain('DUPLICATE of "Interview with Acme (Round 2)"');
  });

  it('approving a suggestion creates an all-day event once', () => {
    runGoLive();
    runProcessNewMail();
    const res = approveSuggestion('m3-0');
    expect(res.status).toBe('created');
    const bill = w.events.find((e) => e.summary.startsWith('Electricity'));
    expect(bill.start).toEqual({ date: '2026-12-20' });
    expect(bill.end).toEqual({ date: '2026-12-21' });
    expect(() => approveSuggestion('m3-0')).toThrow(/No pending suggestion/);
  });

  it('stops cleanly on a rate limit and leaves AI-needing mail unlabeled for the next run', () => {
    runGoLive();
    g.UrlFetchApp.fetch = (url: string, params: any) => {
      w.fetches.push({ url, params });
      return { getResponseCode: () => 429, getContentText: () => '{"error":"quota"}', getHeaders: () => ({ 'Retry-After': '1' }) };
    };
    runProcessNewMail();
    // 1 try + 2 retries on the main model, then the same on the fallback model.
    expect(w.fetches.map((f) => JSON.parse(f.params.payload).model)).toEqual([
      ...Array(3).fill('gemini-3.5-flash-lite'), ...Array(3).fill('gemini-3.1-flash-lite'),
    ]);
    expect(w.events).toHaveLength(0);
    const labeled = w.msgs.filter((m) => m.labels.some((l) => l !== 'INBOX' && l.startsWith('L')));
    // Only the skipped newsletter (which never needs the AI) is done.
    expect(labeled.map((m) => m.id)).toEqual(['m4']);
    const status = JSON.parse(w.props.get('MM_RUN_STATUS')!).processNewMail;
    expect(status.ok).toBe(false);
    expect(status.hasMore).toBe(true);
    expect(status.errors[0]).toMatch(/busy on every model/);
  });

  it('falls back to the second model when the main one is overloaded (503)', () => {
    runGoLive();
    w.busyModels.add('gemini-3.5-flash-lite');
    runProcessNewMail();
    expect(w.events.map((e) => e.summary)).toEqual(['Interview with Acme (Round 2)']);
    const models = w.fetches.map((f) => JSON.parse(f.params.payload).model);
    expect(models).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
    expect(JSON.parse(w.props.get('MM_RUN_STATUS')!).processNewMail.ok).toBe(true);
  });

  it('labels forwarded college mail, including mail MailMind skips or never reads', () => {
    const college = '23xx00000@college.ac.in';
    const fwd = [{ name: 'Delivered-To', value: college }, { name: 'Delivered-To', value: 'me@gmail.com' }];
    w.msgs.push(
      // read by MailMind and analysed (the AI ignores it: no result) → found by search + headers
      { id: 'c1', labels: ['INBOX'], subject: 'Hostel notice', from: 'Warden <w@college.ac.in>', date: NOW - 4_000_000, body: 'Notice', headers: fwd },
      // promotions: MailMind never fetches it, only the search finds it
      { id: 'c2', labels: ['INBOX', 'CATEGORY_PROMOTIONS'], subject: 'Fest merch', from: 'Club <c@college.ac.in>', date: NOW - 5_000_000, body: 'Buy', headers: fwd },
      // forwarded but only visible in X-Forwarded-For (search "misses" it) → headers catch it
      { id: 'c3', labels: ['INBOX'], subject: 'Grades', from: 'Acad <a@college.ac.in>', date: NOW - 6_000_000, body: 'Grades out',
        headers: [{ name: 'X-Forwarded-For', value: `${college} me@gmail.com` }] },
    );
    w.props.set('MM_SETTINGS', JSON.stringify({ dryRun: true, forwardedFrom: [college] }));
    runGoLive();
    runProcessNewMail();
    const collegeLabel = w.labels.find((l) => l.name === 'College')!;
    const tagged = w.msgs.filter((m) => m.labels.includes(collegeLabel.id)).map((m) => m.id).sort();
    expect(tagged).toEqual(['c1', 'c2', 'c3']);
    expect(JSON.parse(w.props.get('MM_RUN_STATUS')!).processNewMail.counts.forwarded_labeled).toBe(3);

    // The backfill tool finds nothing new, and re-runs never double-label.
    runLabelForwardedMail();
    expect(JSON.parse(w.props.get('MM_RUN_STATUS')!).labelForwardedMail.counts.forwarded_labeled).toBeUndefined();
  });
});

describe('Web App API', () => {
  const call = (body: unknown): any => handleApiRequest(typeof body === 'string' ? body : JSON.stringify(body));

  it('refuses everything until setupApi has run, and rejects bad tokens and bodies', () => {
    expect(call({ token: 'x', action: 'status' })).toMatchObject({ ok: false, code: 'server_error' });
    runSetupApi();
    const token = w.props.get('MM_API_TOKEN')!;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(call({ token: 'wrong', action: 'status' })).toMatchObject({ ok: false, code: 'unauthorized' });
    expect(call({ action: 'status' })).toMatchObject({ ok: false, code: 'unauthorized' });
    expect(call('not json')).toMatchObject({ ok: false, code: 'bad_request' });
    expect(call({ token, action: 'deleteEverything' })).toMatchObject({ ok: false, code: 'bad_request' });
  });

  it('serves status, summaries, events, suggestions, settings, today and widget', () => {
    runGoLive();
    runSetupApi();
    const token = w.props.get('MM_API_TOKEN')!;
    const api = (body: object) => call({ token, ...body });

    // Before any mail is processed.
    expect(api({ action: 'today' }).data).toMatchObject({ digest: null, upcoming: [], suggestionsCount: 0 });

    runProcessNewMail();

    const status = api({ action: 'status' }).data;
    expect(status).toMatchObject({ mailbox: 'me@gmail.com', live: true, dryRun: false, aiModel: 'gemini / gemini-3.5-flash-lite' });
    expect(status.jobs.processNewMail.ok).toBe(true);

    // Summary: grouped list from the sheet + one AI call for the overview…
    w.fetches.length = 0;
    const sum = api({ action: 'summary', range: { kind: 'last24h' } }).data;
    expect(sum.totals).toEqual({ emails: 3, analysed: 2, skipped: 1, needsAction: 2 });
    expect(sum.groups.map((g: any) => g.category)).toEqual(['Work', 'Finance', 'Skipped']);
    expect(sum.overview).toBe('Interview Wed 11:00; pay the ₹1,240 bill by 20 Dec.');
    expect(JSON.stringify(sum)).not.toContain('Join https://meet'); // no email bodies
    expect(w.fetches).toHaveLength(1);
    // …and asking again is served from the cache.
    api({ action: 'summary', range: { kind: 'last24h' } });
    expect(w.fetches).toHaveLength(1);
    expect(api({ action: 'summary', range: { kind: 'custom', from: '2026-12-10', to: '2026-12-01' } })).toMatchObject({ ok: false, code: 'bad_request' });

    const events = api({ action: 'events', days: 14 }).data;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      title: 'Interview with Acme (Round 2)', startIso: '2026-12-16T11:00:00+05:30', allDay: false,
      meetingLink: 'https://meet.google.com/abc-defg-hij', location: '', category: 'interview',
    });
    expect(events[0].emailLink).toContain('#all/t-m1');
    expect(api({ action: 'events', days: 999 })).toMatchObject({ ok: false, code: 'bad_request' });

    const sugg = api({ action: 'suggestions' }).data;
    expect(sugg).toHaveLength(1);
    expect(sugg[0]).toMatchObject({ id: 'm3-0', startIso: '2026-12-20', endIso: '2026-12-20', allDay: true, from: 'TPCODL' });

    // Approve with an edited title.
    expect(api({ action: 'approve', id: 'm3-0', edits: { title: 'Pay electricity bill' } }).data).toMatchObject({ status: 'created' });
    expect(w.events.map((e) => e.summary)).toContain('Pay electricity bill');
    const bill = api({ action: 'events', days: 14 }).data.find((e: any) => e.allDay);
    expect(bill).toMatchObject({ title: 'Pay electricity bill', startIso: '2026-12-20', endIso: '2026-12-20' });
    expect(api({ action: 'suggestions' }).data).toHaveLength(0);
    expect(api({ action: 'reject', id: 'm3-0' })).toMatchObject({ ok: false, code: 'not_found' });
    expect(api({ action: 'approve', id: 'nope' })).toMatchObject({ ok: false, code: 'not_found' });

    // Settings: only editable keys, validated.
    const saved = api({ action: 'saveSettings', patch: { readerNames: ['Asha Rao'], autoAddConfidence: 0.9 } }).data;
    expect(saved).toMatchObject({ readerNames: ['Asha Rao'], autoAddConfidence: 0.9, dryRun: false });
    expect(api({ action: 'saveSettings', patch: { dryRun: true } })).toMatchObject({ ok: false, code: 'bad_request' });
    expect(api({ action: 'getSettings' }).data.readerNames).toEqual(['Asha Rao']);

    // Widget + daily digest.
    const widget = api({ action: 'widget' }).data;
    expect(widget.next.length).toBeGreaterThan(0);
    expect(widget.needsAction.map((l: any) => l.id).sort()).toEqual(['m1', 'm3']);
    expect(widget.lastRunOk).toBe(true);

    runDailyDigest();
    const today = api({ action: 'today' }).data;
    expect(today.digest.range.label).toBe('Daily digest · 2026-12-09');
    expect(today.digest.totals.emails).toBe(3);
    // Today shows 7 days ahead: the 16 Dec interview, not the 20 Dec bill.
    expect(today.upcoming.map((e: any) => e.title)).toEqual(['Interview with Acme (Round 2)']);
    // Live last-24h list (no AI): includes everything processed, newest first.
    expect(today.recent.overview).toBe('');
    expect(today.recent.totals.emails).toBe(3);
  });
});
