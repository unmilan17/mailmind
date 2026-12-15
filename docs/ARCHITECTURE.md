# MailMind architecture

```
             ┌───────────────────── Google account (yours) ─────────────────────┐
             │                                                                  │
 Gmail ◄────►│  Apps Script backend  (backend/, TypeScript → esbuild → Code.js) │
 Calendar ◄─►│   • 15-min trigger: scan → filter → clean → AI → calendar        │
             │   • 08:00 IST trigger: daily digest (cached)                     │
             │   • Web App JSON API (token-protected)                           │
             └───────────────┬──────────────────────────────┬───────────────────┘
                             │ UrlFetchApp                  │ HTTPS + token
                             ▼                              ▼
                   Gemini API (free tier)        PWA (GitHub Pages)   Tauri widget   Android widget
                   behind llm.ts adapter         web/                 desktop/       android/ (Kotlin)
                                                       └── shared/ (types, API client, UI)
```

## Folders

| Folder | What | Status |
|---|---|---|
| `backend/` | Apps Script project, managed with clasp | Phase 1 |
| `shared/` | API contract (`index.ts`) and typed API client (`client.ts`) | Phase 3–4 |
| `web/` | Phone app: PWA (Vite + React + TypeScript + Tailwind) on GitHub Pages | Phase 4 |
| `desktop/` | Tauri v2 widget (page in `src/`, window and tray in `src-tauri/`) | Phase 5 |
| `android/` | Android home-screen widget (Kotlin + Jetpack Glance); not an npm workspace | Phase 6 |
| `docs/` | This file and SETUP.md | |

## Backend layout

```
backend/
  appsscript.json     manifest: timezone, OAuth scopes, advanced services (Gmail, Calendar)
  scripts/build.mjs   bundles src/main.ts → dist/Code.js and adds global entry-point stubs
  src/
    config.ts         ALL tunable values (CONFIG) + user-settings defaults (DEFAULT_SETTINGS)
    main.ts           entry points shown in the editor's Run menu (thin wrappers only)
    core/             PURE logic: no Apps Script APIs, unit-tested in Node
      clean.ts        HTML→text, quoted replies, signatures, tracking junk, truncation
      filters.ts      skip rules: blocklist/allowlist, categories, newsletters
      gmailQuery.ts   Gmail search-query building
      mime.ts         walking the MIME tree to find text bodies
      links.ts        "open in Gmail" links for the right account
      dates.ts        IST date maths, ISO parsing, the 14-day weekday table for the AI
      prompt.ts       system prompt, per-batch user prompt, JSON schema of the answer
      extraction.ts   validating the AI's JSON into EmailAnalysis / ExtractedEvent
      decide.ts       create / suggest / ignore per event
      dedupe.ts       duplicate-event detection
      llmResponse.ts  pulling text out of each provider's HTTP response
      sheetSafe.ts    escaping cell values (formula-injection guard)
      settings.ts     merging saved settings over defaults (validated)
      types.ts
    gas/              thin wrappers around Apps Script services
      gmail.ts        Gmail advanced service: list, get, labels, profile
      llm.ts          THE AI adapter (Gemini / Groq), retries + backoff
      calendar.ts     Calendar advanced service: MailMind calendar, events, dedupe lookups
      store.ts        "MailMind Data" Google Sheet: email gists + suggestions
      triggers.ts     the 15-minute schedule
      props.ts        Script Properties (secrets, state, settings)
      runLog.ts       logging + per-job "last run status"
    jobs/
      pipeline.ts     fetch → filter → clean → AI → decide → dedupe → write (shared)
      analyze.ts      one AI batch, with retry on bad JSON / skipped emails
      processMail.ts  the scheduled job
      suggestions.ts  approve / reject suggested events (used by the API in Phase 3)
      tools.ts        setup, previews, testAi, dryRunLast20, goLive, pause
      common.ts
  test/               Vitest: unit tests for core/ + pipeline.integration.test.ts
                      (runs the real jobs against fake Gmail/Calendar/Sheets/Gemini)
```

## How one email flows (Phase 2)

1. `processNewMail` (every 15 min) lists unlabeled mail since the scan start.
2. Filters skip promotions/social/newsletters/blocklist. Skipped mail is labeled done.
3. The rest is cleaned to ≤ 2,000 chars and sent to the AI **8 at a time**, each
   with its sent time in IST and a 14-day weekday table (so "next Tuesday" resolves correctly).
4. The AI returns per email: a gist, category, needs-action and up to 3 events
   (strict JSON schema). Invalid JSON → one retry; skipped emails → one retry.
5. Each event: past / too far / has a calendar invite → ignore; confidence ≥ 0.8 →
   create; 0.5–0.8 → suggestion; else ignore.
6. Before writing, duplicates are checked in the MailMind calendar: same source
   message (private extended property `mmMessageId`), or same start and a similar title.
7. Gists go to the **MailMind Data** sheet (for Phase 3 summaries without re-calling the AI).
8. Only fully handled mail gets the `MailMind/Processed` label; failures retry next run.

**Rule:** anything worth testing goes in `core/` and takes plain data in and
out. `gas/` and `jobs/` stay thin.

## Key decisions

1. **Gmail advanced service instead of GmailApp.** GmailApp labels whole
   threads, so after a thread was labeled "processed", a new reply in it would
   never be scanned. The Gmail API labels single messages, needs the narrower
   `gmail.modify` scope (not full mail access), and returns headers and
   category labels directly. It's still a built-in Apps Script service: no
   Cloud project or OAuth verification needed.

2. **Dedupe by Gmail label.** Every handled message (processed *or* skipped)
   gets `MailMind/Processed`. The scan query excludes that label, so state lives
   in Gmail itself and survives script resets. A message is labeled only after
   its work succeeds; failures are retried on the next run.

3. **Scan start time.** `setup` stores `MM_START_EPOCH` (24 h before setup), so
   the first run doesn't process years of history.

4. **Run safety.** A script lock stops overlapping runs. Each run handles at
   most 30 messages and stops starting new work after 4.5 min (Apps Script's
   limit is 6). Leftover mail is picked up by the next run.

5. **Build pipeline.** clasp 3 no longer compiles TypeScript, so esbuild bundles
   `src/main.ts` into one IIFE and `build.mjs` adds a global function for every
   `export function` in `main.ts`. Apps Script only sees global functions.

6. **Settings in two layers.** `config.ts` holds defaults (change → re-push).
   User preferences (blocklist, thresholds, reminders, dry-run) can be
   overridden at runtime through Script Property `MM_SETTINGS`, which the app's
   Settings screen will write. Invalid overrides are ignored, never fatal.

7. **Dry run by default.** `dryRun: true` until `goLive`, so nothing is labeled
   or added to the calendar until you've seen the logs.

8. **Gemini through the Interactions API** (`/v1beta/interactions`), model
   `gemini-3.5-flash-lite` (free tier, stable), thinking set to `minimal`,
   `store: false`. Google now calls `generateContent` "legacy". The response
   parser also accepts the legacy shape, so a format change degrades gracefully.
   Switching provider = change `CONFIG.ai.provider` + add that key.

9. **Gists stored at processing time.** Each AI call also returns a one-line
   gist per email. Storing these means a "last 7 days" summary needs at most one
   AI call over short gists, instead of re-reading hundreds of emails.

10. **A Sheet for data, not Script Properties.** Script Properties cap at 9 KB
    per value / 500 KB total; a Sheet is effectively unlimited and you can open
    it to see exactly what was stored. Cell values are escaped so an email
    subject like `=IMPORTXML(…)` can never run as a formula.

11. **Calendar invites skipped by default.** Emails with an `.ics` invite are
    usually already on your main calendar, so MailMind doesn't add a second copy
    (setting `skipCalendarInvites`).

## Script Properties used

| Key | Contents |
|---|---|
| `MM_START_EPOCH` | Scan start (epoch seconds) |
| `MM_SETTINGS` | JSON overrides of `DEFAULT_SETTINGS` |
| `MM_RUN_STATUS` | JSON: job name → last run status |
| `MM_ACCOUNT_EMAIL` | Mailbox address (for Gmail links) |
| `MM_CALENDAR_ID` | Id of the MailMind calendar |
| `MM_SHEET_ID` | Id of the MailMind Data sheet |
| `GEMINI_API_KEY` | AI key (you add this by hand) |
| `MM_API_TOKEN` | Secret token for the Web App API (created by `setupApi`) |

## Summaries (Phase 3)

- Every handled email (analysed **and** skipped) is a row in the **MailMind Data**
  sheet's `emails` tab, with its one-line gist, category and needs-action flag.
- A summary for any window (`today`, `last24h`, `last7d`, custom ≤ 31 days) is
  built from those rows: "Needs action" first, then Work → Finance → Personal →
  Shopping/Orders → Other → Skipped, newest first, with counts. **No AI needed.**
- An optional 2-3 sentence AI overview is added on top. It's cached in the
  sheet's `cache` tab under an MD5 hash of its input, so asking again for the
  same emails, or reopening the app, never calls the AI twice.
- `dailyDigest` (trigger, 08:00–08:59 IST) catches up on new mail, saves the
  last-24-hours summary as `digest:latest`, and prunes email rows older than
  90 days and the cache beyond 200 entries.
- **Shortlist safety net** (`readerNotInPeopleList`): if an email looks like a
  shortlist/schedule and none of your names/roll number appear in it, its events
  can only become suggestions, never auto-added, whatever the AI said.

## AI fallback and forwarded mail

- **Fallback model:** `llm.ts` tries `gemini-3.5-flash-lite` (3 tries with backoff), then
  `gemini-3.1-flash-lite` (both free, stable). It switches only on 503 (overloaded)
  or 429 (out of free quota). Each model has its own free quota.
- **Forwarded mail label:** each run labels mail whose Delivered-To / X-Forwarded-For
  is in `settings.forwardedFrom`. It finds it two ways: a cheap `deliveredto:` Gmail search,
  which also covers promotions MailMind never reads, plus a header check on the
  messages it reads anyway. `labelForwardedMail` backfills old mail.
- **Overview time:** the overview prompt starts with the current hour, so past
  events aren't called upcoming. The hour, not the minute, so the cache still works.

## Web App API (Phase 3)

The contract (every request and response type) lives in **`shared/src/index.ts`**,
imported by the backend now and by the PWA and widget later.

- `POST <…/exec>` with body `{"token": "...", "action": "...", ...}` sent as
  `Content-Type: text/plain`. Apps Script can't answer CORS preflights; text/plain
  avoids them. Apps Script can't read request headers either, which is why the
  token is in the body. It never goes in the URL, so it never lands in logs or history.
- Actions: `status`, `today`, `widget`, `summary`, `events`, `suggestions`,
  `approve` (with optional edits), `reject`, `getSettings`, `saveSettings`.
- Responses: `{ok: true, data}` or `{ok: false, code, error}`. Codes are
  `unauthorized`, `bad_request`, `not_found` and `server_error`. Internal errors are
  logged, never sent to the client.
- Token: 64 random hex chars in Script Properties, compared in constant time.
  `rotateApiToken` replaces it.
- Responses carry gists, subjects and events, **never email bodies**.
- Deployed "Execute as: me, Who has access: Anyone". The token is the access control.
  `doGet` returns only a "running" message.
- Settings via the API are limited to `EDITABLE_SETTINGS` and validated by
  `mergeSettings`. `dryRun` can only be changed by `goLive` / `pause`.

## Free-tier limits that shape the design (consumer Gmail account)

| Limit | Value | How we stay inside it |
|---|---|---|
| Single run time | 6 min | 4.5 min budget, resume next run |
| Total trigger run time | 90 min/day | Runs with no new mail finish in ~2 s; 96 runs/day stays well under |
| URL fetches (AI calls) | 20,000/day | Several emails per AI call |
| Calendar events created | ~5,000/day | Not a concern |
| Script Property value | 9 KB each | Status keeps at most 10 errors; caches are trimmed |

## Phone app (Phase 4)

- **Hosting:** `.github/workflows/pages.yml` tests, builds and publishes `web/dist`
  to GitHub Pages on each push. `BASE_PATH` is set from the repo name.
- **No secrets in the build.** On first launch you enter the Web App URL and the
  token, or open a setup link `…/#connect=<base64url {u,t}>` (from
  `npm run api -- link`, shown as a QR code).
  - The fragment is never sent to any server. The app removes it from the
    address bar and history at once, and `no-referrer` keeps it out of referrers.
  - The link accepts only `https://script.google.com/…/exec` URLs, so a crafted
    link can't point the app at someone else's server.
- **On the device (localStorage):** the connection, plus the last answer of each
  screen, so the app opens instantly and works offline. Disconnect deletes all of it.
- **Service worker** (vite-plugin-pwa / Workbox) precaches only the app files.
  API answers never go into its cache, and requests use `cache: 'no-store'`.
  When a new version is ready, a "Reload" bar appears; the app doesn't switch
  versions while you're using it.
- If the server answers `unauthorized` (the token was rotated), the app goes back
  to the Connect screen and keeps the URL filled in.
- Times are always shown in IST, whatever the phone's time zone.
- **Design:** "postal ink" palette (navy on cool paper). Highlighter yellow is
  used only for "needs action". Fonts: Bricolage Grotesque for headings and
  overviews, Atkinson Hyperlegible Next for text. Light/dark follows the phone.

## Desktop widget (`desktop/`)

- **Page** (`desktop/src`): React, built only from `@mailmind/shared/ui` in compact
  mode (`dense` rows, `ScreenHeader compact`, `WidgetFrame`). It calls the
  `widget` API action on start, every 15 minutes, on tray "Refresh now", and
  when the window regains focus after 5+ minutes. The last answer is cached
  locally, so it shows something offline.
- **Shell** (`desktop/src-tauri/src/lib.rs`): frameless 320×540 window, tray
  menu, pin on top / keep behind windows, see-through (85% background),
  start with Windows (switched on once at first run), single instance,
  remembered position and size. Preferences: `%APPDATA%\com.mailmind.widget\widget.json`.
- **Connection**: the token is entered (or pasted as a setup link) once and
  kept in the widget's own WebView storage, never in the build.
- **Full summary** opens the hosted phone app in a second window. That window
  is a plain web page: it gets no Tauri permissions, may only navigate within
  the app's own GitHub Pages path, and opens other links in the browser.
- **Security policy** (CSP): the page may only contact the Apps Script Web App.

## Android widget (`android/`)

A small sideloaded Kotlin app, built with Gradle (`npm run android:build` runs
`android/build.mjs`). It doesn't share code with the TypeScript packages, so
the few rules it repeats are kept identical on purpose and tested in both:
setup-link format and URL/token checks (`Setup.kt` ↔ `shared/src/client.ts`),
IST date formats (`Format.kt` ↔ `shared/src/format.ts`).

- **Widget** (`MailMindWidget.kt`, Jetpack Glance): header, status line, up to
  3 "Needs action" emails and 3 next events, "Open full summary". Grand Piano
  lacquer colours. Rows open the email/event link (https only); the header
  opens the phone app.
- **Refresh** (`Refresh.kt`): a WorkManager job every 15 minutes (Android's
  minimum) when online, plus an immediate run from the refresh button. Each
  run calls the `widget` API action (`Api.kt`: POST text/plain JSON, follows
  Apps Script's redirect to googleusercontent.com by hand), saves the answer,
  and pushes it into every widget's Glance state (`WidgetState.kt`).
- **Connect screen** (`ConnectActivity.kt`): paste a setup link or URL + token,
  or receive one from the phone app's Settings → "Connect home-screen widget".
  That button opens an `intent://` link naming the app's package, so only this
  app can receive it. The link is checked by a real API call before saving.
- **Storage**: app-private SharedPreferences. Backups and device-to-device
  transfer are switched off, so the token never leaves the phone.
- **Signing**: a private key made on the first build in `android/keystore/`
  (git-ignored). The release build is shrunk with R8; Glance click actions are
  kept by `proguard-rules.pro` because Glance creates them by reflection.
