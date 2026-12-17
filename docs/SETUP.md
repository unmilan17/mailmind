# MailMind setup guide

A step-by-step guide for a beginner. Every step says where to click or what to
type. Commands go in **PowerShell** (Start menu → type "PowerShell" → Enter).

> Everything here is free. MailMind runs as *your own* Apps Script project
> inside *your own* Google account. No other server ever sees your mail, except
> the AI provider (added in Phase 2), which sees the cleaned, shortened text.

---

## Part 0: Which Google account (you have two)

MailMind runs inside **one** Google account and can only read that account's
mailbox. Setup:

| Account | Role |
|---|---|
| **you@gmail.com** (personal) | Runs MailMind. Use it for every login in this guide, and later for the Gemini API key. |
| **rollno@college.ac.in** (college) | Forwards a copy of its new mail to the personal account, so MailMind sees both. |

Why this way: college (Workspace) accounts are controlled by the college's IT
admin, who can block Apps Script, the Gmail API or Gemini at any time. A
personal account has none of those limits.

### 0.1 Forward college mail to your personal Gmail (about 5 minutes)

1. On a computer, open https://mail.google.com signed in as **rollno@college.ac.in**.
2. Click the **gear ⚙** (top right) → **See all settings**.
3. Open the **Forwarding and POP/IMAP** tab.
4. Click **Add a forwarding address**, type `you@gmail.com`, then **Next** → **Proceed** → **OK**.
   - **If that button is missing, greyed out, or says forwarding is disabled by your administrator:** your college blocks forwarding. Stop here and tell me; I'll add support for running a second copy of MailMind in the college account instead.
5. Switch to **you@gmail.com**. Open the email **"Gmail Forwarding Confirmation"** and click the link in it.
6. Back in the college account's **Forwarding and POP/IMAP** tab, reload the page, then select
   **Forward a copy of incoming mail to you@gmail.com** and **keep … copy in the Inbox**.
7. Scroll down and click **Save Changes**.
8. Test it: from any other address, send an email to rollno@college.ac.in. It should show up in you@gmail.com within a minute or two.

Only **new** college mail is forwarded; older mail stays where it is. Your
college inbox keeps its copy, so nothing changes there.

### 0.2 Label all forwarded college mail (so you can delete it in one go later)

MailMind does this itself (from Phase 3 on). Every 15 minutes it puts the
Gmail label **College** on mail that came through your college forwarding.
That includes mailing-list mail and promotions, because forwarding keeps the
original `Delivered-To` address.

1. In the Apps Script editor: **⚙ Project Settings → Script Properties → MM_SETTINGS → Edit**.
   Add your college address inside the existing `{ … }`, with a comma after the previous entry:
   ```json
   "forwardedFrom": ["rollno@college.ac.in"]
   ```
   Keep everything else in it as it is, **especially `"dryRun": false`**.
   Optional: `"forwardedLabel": "Uni"` uses another label name (default `College`).
2. Click **Save script properties**.
3. Run **`labelForwardedMail`** once. It labels all the college mail you
   already have, of any date. New mail is then labelled automatically.
4. Check in Gmail: search `label:College`.

(You don't need a Gmail filter for this. If you made one earlier, it's harmless.)

**To delete all college mail later:** search `label:College` → tick the
select-all box (top left) → click **Select all conversations that match this
search** → click the **trash** icon. Trash empties itself after 30 days.

---

## Part 1: Backend (Phase 1)

### 1.1 Check the tools are installed

```powershell
node --version   # needs v20 or newer
npm --version
```

If either says "not recognized", install Node.js LTS from https://nodejs.org
(click the big LTS button, run the installer, accept the defaults), then close
and reopen PowerShell.

### 1.2 Turn on the Apps Script API (one time)

clasp (the tool that uploads code to Google) needs this switch on.

1. Open https://script.google.com/home/usersettings signed in as **you@gmail.com**.
   (If several accounts are signed in, click your profile picture at the top right and switch.)
2. Click **Google Apps Script API**, then switch it **On**.

> **Google Workspace (work/school) accounts:** if the switch is greyed out or a
> later step says "access blocked", your admin has disabled Apps Script or
> the Gmail API. Use a personal @gmail.com account, or ask the admin.

### 1.3 Install the project's dependencies

```powershell
cd D:\emailSummerizer
npm install
```

### 1.4 Log clasp in to your Google account

```powershell
cd D:\emailSummerizer\backend
npm run login
```

1. A browser tab opens. Pick **you@gmail.com** (not the college account).
2. Click **Allow**. The tab says "Logged in"; you can close it.

Your login is saved in `C:\Users\<you>\.clasprc.json`. Never share that file.

### 1.5 Create the Apps Script project (one time)

```powershell
npm run create
```

This creates a project called **MailMind** in your Google account and writes
`backend\.clasp.json`, which links this folder to it. (It is git-ignored.)

### 1.6 Upload the code

```powershell
npm run push
```

This type-checks, runs the unit tests, builds `dist\Code.js`, and uploads it.
Run it again after every code change. If it asks "Manifest file has been
updated. Do you want to push and overwrite?", the `--force` flag already
answers yes.

### 1.7 Open the project and authorize it

```powershell
npm run open
```

The Apps Script editor opens in your browser.

1. In the left sidebar, click **Code.gs** (the uploaded `Code.js`).
2. At the top, in the function dropdown next to **▷ Run** / **Debug**, choose **`setup`**.
3. Click **▷ Run**.
4. A box says "Authorization required". Click **Review permissions**.
5. Pick your Google account.
6. You'll see **"Google hasn't verified this app"**. This is normal for your
   own private script. Click **Advanced** (bottom left), then **Go to MailMind (unsafe)**.
7. Review the permissions (Gmail, Calendar, connect to external services,
   manage triggers) and click **Allow**.
8. The **Execution log** panel opens at the bottom. You should see:
   ```
   [setup] reading mailbox: you@gmail.com
   [setup] labels ready: "MailMind/Processed" (id Label_…)
   [setup] scan start set: mail received after 2026-12-07 14:40 IST will be processed
   [setup] dryRun=true, …
   ```

The permissions are requested now for all phases (Calendar and the AI
connection are used from Phase 2 on), so you only see this screen once.

### 1.8 Phase 1 tests

Run each function the same way: choose it in the dropdown, then click **▷ Run**.

| # | Run | What you should see | Writes anything? |
|---|-----|---------------------|------------------|
| 1 | `previewRecentEmails` | Your 20 newest inbox emails, each marked `PROCESS` or `SKIP (reason)`. Processed ones show their **cleaned text** (no HTML, no quoted replies, no signature) and an `open:` link. Copy one link into your browser: it should open that email in the **personal** account. | No |
| 2 | `processNewMail` | `query: …`, then every new email since setup with its decision, ending with `DRY RUN: would label N message(s)`. | No (dry run) |
| 3 | `testLabeling` | 3 subjects labeled. In Gmail, the sidebar shows **MailMind → Processed** containing those 3 emails. | Yes: a label only |
| 4 | `resetProcessedLabels` | `unlabeled: 3`. The label is now empty in Gmail. | Removes the label |
| 5 | `showStatus` | Your settings and the last-run status of every job, as JSON. | No |

**What to check in test 1:** are newsletters or promotions you care about
being skipped, and is anything important missing from the cleaned text? Tell
me any sender or email type that's wrong, and I'll adjust the rules.

> If `processNewMail` finds 0 emails: it only looks at mail received after the
> "scan start" time from step 1.7 (24 h before you ran `setup`), and it skips
> Promotions and Social. Wait for a new email, or use `previewRecentEmails`.

### 1.9 Run the unit tests yourself (optional)

```powershell
cd D:\emailSummerizer\backend
npm test
```

---

## Part 2: AI + Calendar (Phase 2)

### 2.1 Upload the new code

```powershell
cd D:\emailSummerizer\backend
npm run push
```

Then **reload** the Apps Script editor tab (F5) so the new functions appear in
the dropdown.

### 2.2 Get a free Gemini API key

1. Open https://aistudio.google.com/apikey signed in as **you@gmail.com**
   (not the college account; college accounts often can't use AI Studio).
2. If it asks you to accept terms, tick the box and continue.
3. Click **Create API key**. If it asks for a project, choose **Create API key in new project**.
4. Click **Copy** next to the new key (it looks like `AIza…`).

> ⚠ **Never click "Set up billing" / "Upgrade"** for this key. Without billing
> the key stays on the free tier and can never cost money. With billing it
> becomes a paid key. If you hit the free limit, MailMind just waits and tries
> again in the next run.
>
> Keep the key secret: don't paste it into chats, screenshots or code.
> It only goes in the next step.

### 2.3 Save the key in the script (never in code)

1. In the Apps Script editor, click the **gear icon ⚙ (Project Settings)** in the far-left bar.
2. Scroll to the bottom to **Script Properties** and click **Add script property**.
3. **Property:** `GEMINI_API_KEY`  **Value:** paste your key.
4. Click **Save script properties**.

You'll also see `MM_…` properties there; those are MailMind's own state. Don't edit them.

### 2.4 Test the key: run `testAi`

1. Click **< > Editor** (left bar), choose **`testAi`** in the dropdown, click **▷ Run**.
2. **A permission screen appears again.** MailMind now also asks to manage
   spreadsheets (for the "MailMind Data" sheet). Same as before: your account →
   **Advanced** → **Go to MailMind (unsafe)** → **Allow**. Then click **▷ Run** again if needed.
3. Good result:
   ```
   [testAi] provider=gemini model=gemini-3.5-flash-lite status="completed"
   [testAi] text: {"ok": true, "model_says": "Hello!"}
   ```
   If you see an error, or `text:` is empty, send me the log. Blank out the key if it appears anywhere.

### 2.4b Tell MailMind who you are (personal settings)

This lets the AI tell whether a shortlist or interview schedule includes **you**,
and makes sure all college mail is read. It goes in a Script Property, not in
the code, because the code will be on public GitHub in Phase 4.

1. **⚙ Project Settings** → **Script Properties** → **Edit script properties** → **Add script property**.
2. **Property:** `MM_SETTINGS`
3. **Value:** copy this exactly, all on one line:
   ```
   {"readerNames":["Your Full Name","Firstname","ROLLNO123"],"senderAllowlist":["college.ac.in"]}
   ```
4. **Save script properties**.

`senderAllowlist` means mail from these senders is always processed, even if it
looks like a newsletter or lands in Promotions. You can add more later, for
example `"codeforces.com"` if you want contest times as suggested events.

> If `MM_SETTINGS` already exists (it appears after `goLive` or `pause`), don't
> replace it. Send me its current value and I'll tell you what to change.

### 2.5 The dry run: `dryRunLast20`

Choose **`dryRunLast20`** → **▷ Run**. It runs everything on your 20 newest
inbox emails but **writes nothing**: no labels, no calendar events, no sheet.
It uses about 3 of your free AI requests.

How to read the log:

```
Wednesday 2026-12-09 10:12 IST | PROCESS | from hr@acme.com | "Interview: Round 2"
   ↳ [Work] Acme invites you to round 2  ⚑ ACTION: Confirm by Friday
      event "Interview with Acme (Round 2)" Wed 2026-12-16 11:00–12:00 IST [interview] +link → WOULD CREATE (confidence 95%)
Wednesday 2026-12-09 09:40 IST | PROCESS | from bills@tpcodl.com | "Your bill"
   ↳ [Finance] Electricity bill ₹1,240 due 20 Dec  ⚑ ACTION: Pay by 20 Dec
      event "Electricity bill due ₹1,240" 2026-12-20 (all day) [bill_due] → WOULD SUGGEST (confidence 70%)
```

| Result | Meaning |
|---|---|
| `WOULD CREATE` | Confidence ≥ 80%: would be added to the MailMind calendar automatically |
| `WOULD SUGGEST` | 50–80%: would wait in the app's "Suggested" list for you to approve. Events you're not personally booked/registered/required for (open talks, "apply if interested") are capped at 70%, so they always land here. |
| `IGNORE (…)` | Too unsure, already over, or the email had a calendar invite (Google Calendar already has it) |
| `DUPLICATE` | That event is already in the MailMind calendar |
| `↳ [Category] gist` | The one-line summary that Phase 3's digests will use |

**Check:** are the dates and times right? Is anything missing, or invented?
Send me the log, with anything private blanked out, before going live.

### 2.6 Go live: `goLive` (only after I've seen your dry run)

Choose **`goLive`** → **▷ Run**. It:
- creates a calendar called **MailMind** (in Google Calendar on the web: left side, "My calendars"),
- creates a Google Sheet **MailMind Data** in your Drive (the log prints its link),
- turns off dry-run and starts running `processNewMail` **every 15 minutes**.
  The first run catches up on mail since your setup day.

To see MailMind events on your **Android phone**: open the **Google Calendar**
app → **☰ menu** → scroll to **you@gmail.com** → make sure **MailMind** is ticked.

### 2.7 Checking on it, and undo

| Want to… | Do this |
|---|---|
| See what each run did | Editor → **Executions** (left bar, ☰ list icon) → click a run |
| See pending suggestions | Run **`listSuggestions`** (the app gets approve/reject buttons in Phase 4) |
| Stop everything | Run **`pause`**: removes the schedule and turns dry-run back on. Nothing is deleted. |
| Remove all MailMind events | Google Calendar (web) → MailMind → ⋮ → **Settings and sharing** → **Delete calendar**. A new one is created next time it's needed. |
| See what's stored | Open the **MailMind Data** sheet in Google Drive |

**Free-tier limits:** Google shows your current Gemini limits at
https://aistudio.google.com/rate-limit. MailMind sends up to 8 emails per
request and only calls the AI when new mail arrives, so a normal day uses a few
dozen requests at most.

## Part 3: Summaries + Web App API (Phase 3)

### 3.1 Upload the new code and go live

```powershell
cd D:\emailSummerizer
npm install
cd backend
npm run push
```

Reload the editor (F5). Then run **`goLive`** (see 2.6). It now also schedules
the **daily digest** every morning between 08:00 and 08:59 IST. (Apps Script
picks the minute within that hour; it can't promise exactly 08:00.)

### 3.2 Create the API token: `setupApi`

Run **`setupApi`**. It creates a long random secret called `MM_API_TOKEN` in
**⚙ Project Settings → Script Properties**. That token is the password for your
API: the phone app and desktop widget send it with every request, and anything
without it is refused.

> Treat it like a password: don't share it or put it in screenshots. If it ever
> leaks, run **`rotateApiToken`** and enter the new one in your apps.

### 3.3 Deploy the Web App (one time)

1. In the Apps Script editor, click the blue **Deploy** button (top right) → **New deployment**.
2. Click the **gear ⚙** next to "Select type" → **Web app**.
3. **Description:** `MailMind API`
4. **Execute as:** **Me (you@gmail.com)**
5. **Who has access:** **Anyone**
   (Not "Anyone with Google account": the phone app can't sign in to Google.
   Your token is what keeps strangers out.)
6. Click **Deploy**. If asked to authorize, do the same Advanced → Allow steps as before.
7. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`.
   The apps will need it, so keep it somewhere handy (it's not secret like the token,
   but don't post it publicly either).

### 3.4 Check it in the browser

Paste the Web app URL into your browser. You should see:
```
{"ok":true,"data":{"app":"MailMind","message":"API is running. Apps use POST with a token."}}
```
This page shows no data. Your summaries need the token.

### 3.5 Test the API from your PC

1. Create the (git-ignored) config file:
   ```powershell
   notepad D:\emailSummerizer\backend\.api.local.json
   ```
   Click **Yes** to create it, paste this (with your URL and token), then save and close:
   ```json
   { "url": "https://script.google.com/macros/s/PASTE…/exec", "token": "PASTE-MM_API_TOKEN-HERE" }
   ```
2. Try these:
   ```powershell
   cd D:\emailSummerizer\backend
   npm run api -- status                    # live: true, last run of each job
   npm run api -- summary today             # today's emails, grouped, with an overview
   npm run api -- summary last7d
   npm run api -- events                    # upcoming MailMind events
   npm run api -- suggestions               # events waiting for approval
   npm run api -- widget                    # what the desktop widget will show
   npm run api -- status --wrong-token      # must say "unauthorized"
   ```

### 3.6 Digest and summary from the editor

- **`previewSummary`**: logs the last-24-hours summary as readable text.
- **`dailyDigest`**: builds and saves the digest now, instead of waiting for 8 AM.
  After that, `npm run api -- today` includes it.

### 3.7 After every future code update (important)

The **Web App runs the version you deployed**, not the latest push (the
schedules always run the latest code). So after `npm run push`, if the API
changed:

1. **Deploy** → **Manage deployments**.
2. Click the **pencil ✏** on "MailMind API".
3. **Version:** **New version** → **Deploy**.

The URL stays the same, so the apps keep working.

## Part 4: Phone app (Phase 4)

The phone app is a website that installs like an app (a "PWA"). GitHub Pages
hosts it for free. The code is public, but **no token, URL or mail data is in
it**: you connect your phone once, and that stays on the phone.

### 4.1 Update the backend first

```powershell
cd D:\emailSummerizer\backend
npm run push
```
Then do **step 3.7** (Deploy → Manage deployments → ✏ → New version → Deploy).

### 4.2 Make the GitHub repository (one time)

1. Sign in at https://github.com.
2. Open https://github.com/new
   - **Repository name:** `mailmind`
   - **Public** (free GitHub Pages needs a public repo)
   - Leave "Add a README", .gitignore and license **unticked**.
   - Click **Create repository**.
3. Open https://github.com/settings/emails, tick **Keep my email addresses private**,
   and copy the address shown that ends in `@users.noreply.github.com`.
   Your commits will show that address instead of your Gmail.

### 4.3 Upload the code (first time)

In PowerShell (replace the email with the one you copied):

```powershell
cd D:\emailSummerizer
git config user.name "unmilan17"
git config user.email "PASTE-ID+unmilan17@users.noreply.github.com"
git add .
git status
```

Check the list `git status` prints. It must **not** contain `.clasp.json`,
`.api.local.json` or anything in `node_modules` or `dist` (they are ignored). Then:

```powershell
git commit -m "MailMind: backend, API and phone app"
git remote add origin https://github.com/unmilan17/mailmind.git
git push -u origin main
```

The first push opens a browser window asking you to sign in to GitHub.
Choose **Sign in with your browser** and approve.

### 4.4 Turn on GitHub Pages (one time)

1. On https://github.com/unmilan17/mailmind → **Settings** → **Pages** (left menu).
2. **Source:** **GitHub Actions**.
3. Go to the **Actions** tab → **Deploy phone app** → **Run workflow** → **Run workflow**.
4. Wait for the green tick (2–3 minutes). The app is now at
   **https://unmilan17.github.io/mailmind/**

### 4.5 Connect and install on your phone

1. On your PC:
   ```powershell
   cd D:\emailSummerizer\backend
   npm run api -- link
   ```
   A QR code appears. It contains your token, so don't screenshot it.
2. On your Android phone, open the **Camera** (or Google Lens), point it at the
   code, and tap the link. Chrome opens **Connect this phone** with everything filled in.
3. Tap **Connect**. You'll see today's digest.
4. Install it: Chrome **⋮ menu → Add to Home screen → Install** (or **Settings → Install app**
   inside MailMind). It now opens from your home screen like any app.

No camera handy? Open the app and type the Web App URL and the `MM_API_TOKEN` by hand.

### 4.6 Later

- **App updates:** `git add .`, `git commit -m "…"`, `git push`. The app rebuilds itself,
  and your phone shows **A new version of MailMind is ready → Reload**.
- **Lost phone / token leaked:** run `rotateApiToken` in Apps Script. The old token stops
  working everywhere. Connect again with `npm run api -- link`.
- **Remove it from a phone:** MailMind **Settings → Disconnect this device**.

## Part 5: Desktop widget (Phase 5)

A small always-visible window: the next 3 events, up to 3 "Needs action"
emails, and the unread-important count. It refreshes every 15 minutes, starts
with Windows, and lives in the system tray (the ^ area next to the clock).

### 5.1 Install the build tools (once, free)

1. **Microsoft C++ Build Tools.** In PowerShell:
   ```
   winget install --id Microsoft.VisualStudio.2022.BuildTools --exact --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
   ```
   Approve the Windows admin prompt. It takes 10–20 minutes and about 6 GB.
   If it says *"Another installation is already in progress"*, another program
   is installing something: restart the PC and run it again.
2. **Rust.** `winget install --id Rustlang.Rustup --exact`
3. Close and reopen the terminal, then check: `cargo --version` prints a version.

WebView2 (which draws the widget) is already part of Windows 11.

### 5.2 Build the installer

From the project folder:
```
npm install
npm run widget:build
```
The first build downloads and compiles a lot (10–15 minutes). Later builds take
about a minute. The installer appears at
`desktop\src-tauri\target\release\bundle\nsis\MailMind_0.1.0_x64-setup.exe`.

### 5.3 Install and connect

1. Double-click `MailMind_0.1.0_x64-setup.exe`. It installs just for you (no
   admin prompt). If Windows SmartScreen says "Windows protected your PC", click
   **More info → Run anyway** (the app isn't code-signed; signing costs money).
2. The widget opens on the **Connect** screen. In the `backend` folder run:
   ```
   npm run api -- link --show-link
   ```
   Copy the long link it prints (starting `https://…#connect=`), paste it into
   the first box, and click **Connect**.
   *(Or paste the Web App URL in the first box and the API token in the second.)*
3. The token is kept only on this PC (in your Windows user profile).

### 5.4 Using it

- **Move it:** drag the title. **Resize:** drag an edge. Both are remembered.
- **Click a row** to open the email or the calendar event in your browser.
- **Open full summary** opens the whole phone app in its own window (the
  first time, it connects itself).
- **Pin button** in the widget: keep it on top of other windows.
- **Tray icon** (left-click shows/hides; right-click for the menu):
  Refresh now · Always on top · Keep on desktop (behind other windows) ·
  See-through · Start with Windows · Disconnect this PC · Quit MailMind.
- **×** hides it to the tray; it keeps refreshing. Quit is in the tray menu.

### 5.5 Updating or removing it

- **Update:** after pulling new code, run `npm run widget:build` again and run
  the new installer over the old one. Your connection and window position stay.
- **Remove:** Windows Settings → Apps → Installed apps → MailMind → Uninstall.

---

## Part 6: Android widget (Phase 6)

A home-screen widget for your phone: the same next events, "Needs action"
emails and unread count as the desktop widget. It refreshes every 15 minutes
(the shortest Android allows) and has a refresh button. It's a small app you
install yourself (no Play Store: publishing there costs a fee).

### 6.1 Build the app (on the PC)

You need **Android Studio** (free). It's already on this PC; if it ever isn't,
install it from https://developer.android.com/studio and open it once so it
downloads the Android SDK. Then, from the project folder:
```
npm run android:build
```
The first build downloads Gradle and libraries (5–10 minutes). The app appears
at `android\dist\MailMind-widget.apk`.

The first build also makes your **private signing key** in `android\keystore\`
and `android\keystore.properties`. Git ignores both. **Back them up** (for
example to a USB drive): Android only installs an update if it's signed with
the same key. If you lose them, uninstall the app and install the new build.

### 6.2 Put it on your phone

Pick one:
- **USB cable:** plug the phone in, pull down the notification "Charging this
  device via USB", choose **File transfer**. In File Explorer, copy
  `MailMind-widget.apk` into the phone's **Download** folder.
- **Google Drive:** upload `MailMind-widget.apk` at https://drive.google.com,
  then open it in the Drive app on the phone.

### 6.3 Install

1. On the phone, open **Files** (or Drive), go to **Download**, tap
   `MailMind-widget.apk`.
2. If it says *"For your security, your phone is not allowed to install
   unknown apps from this source"*: tap **Settings**, turn on **Allow from
   this source**, press Back.
3. Tap **Install**. If Play Protect warns about an unknown app, tap
   **More details → Install anyway** (it's your own app, not from the store).
4. Tap **Open**.

### 6.4 Connect and add the widget

1. Open the **MailMind phone app** (the one from Part 4), go to **Settings**,
   and tap **Connect home-screen widget**. Android opens the widget app with
   your connection filled in; tap **Connect**.
   *(Or paste the link from `npm run api -- link --show-link` into the widget
   app's box.)*
2. Tap **Add widget to home screen**, then **Add to home screen**. (Or: touch
   and hold an empty spot on the home screen → **Widgets** → **MailMind**.)
3. Resize it by touching and holding it, then dragging the handles.

Using it: tap a row to open that email or event; tap **Today** or **Open full
summary** for the phone app; the brass arrow refreshes now. To reconnect or
disconnect, open the MailMind widget app (or touch and hold the widget and tap
the pencil, on Android 12 and later).

### 6.5 Updating or removing it

- **Update:** `npm run android:build` again, then install the new APK over the
  old one (6.2–6.3). Your connection stays.
- **Remove:** touch and hold the app icon → **App info → Uninstall**. That
  deletes the token from the phone too.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `User has not enabled the Apps Script API` | Do step 1.2, wait a minute, retry. |
| `npm run push` fails on tests or types | The error shows the file and line. Send me the output. |
| `Gmail advanced service is not enabled` | Run `npm run push` again (it uploads `appsscript.json`, which enables it), then reload the editor. |
| `npm.ps1 cannot be loaded because running scripts is disabled` | Run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, answer `Y`. |
| **Wrong account:** `setup` says `reading mailbox: rollno@college.ac.in` | In `backend`, run `npx clasp logout`, delete `backend\.clasp.json`, then repeat 1.4–1.7 choosing you@gmail.com. |
| `No AI key` error | Do step 2.3; the property name must be exactly `GEMINI_API_KEY`. |
| `AI HTTP 400/403` | Key wrong or not allowed. Make a new key in AI Studio (2.2) and replace the property value (2.3). |
| `AI rate limit (429)` | Free quota used up for now. Nothing is lost: the mail is retried in the next run. |
| Event at the wrong time | Send me the dry-run line and the email's wording; I'll tune the prompt. Then delete the event in Calendar. |
| API says `unauthorized` | The token in your app / `.api.local.json` doesn't match `MM_API_TOKEN` exactly (check for spaces). |
| Widget build: `linker link.exe not found` | The C++ Build Tools aren't installed (5.1, step 1). |
| Widget build: `cargo` not found | Close and reopen the terminal after installing Rust (5.1, step 3). |
| Widget says "MailMind could not be reached" | Check the internet connection; it keeps showing the last copy and retries every 15 minutes. |
| Android build: `Java not found` / `Android SDK not found` | Install Android Studio and open it once (6.1). |
| Android: "App not installed" when updating | The new APK was signed with a different key (6.1). Uninstall the old app, then install. |
| Android: "Connect home-screen widget" opens a GitHub page | The widget app isn't installed on that phone yet (6.2–6.3). |
| Android widget says "Couldn’t refresh" or stays old | Open the MailMind widget app: it refreshes right away and says what’s blocking it. Usually Data Saver (tap **Allow background data**, turn on **Unrestricted mobile data usage**) or battery settings (tap **Let the widget refresh** → **Allow**, or Settings → Apps → MailMind → Battery → **Unrestricted**). Xiaomi, Redmi, POCO, Oppo, Realme, Vivo and OnePlus phones also need **Autostart** (or "Allow auto-launch") turned on for MailMind, and stop jobs when the app is swiped out of Recents, so leave it there or lock it. |
| API answers with an HTML page instead of JSON | Use the URL ending in `/exec` (not `/dev`), and make sure "Who has access" is **Anyone**. |
| API doesn't have a new feature yet | Do step 3.7 (deploy a new version). |
| Summary is missing very recent mail | Mail is processed every 15 minutes; the summary covers what's been processed. |
| Phone app says "Can’t reach MailMind" | No internet, or the Web App was deleted. Open the /exec URL in the phone's browser to check. |
| Phone app asks to connect again | The token was changed (`rotateApiToken`). Connect again with `npm run api -- link`. |
| GitHub Actions run is red | Open it, click the failed step, and send me the last lines. |
| Want to start over | Delete `backend\.clasp.json`, then repeat from 1.5. (The old project stays in https://script.google.com and can be deleted there.) |
