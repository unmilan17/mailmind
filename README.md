# MailMind

Personal, $0 AI email assistant: reads Gmail on a schedule, adds detected
events (meetings, interviews, deadlines, bills, flights, exams) to a separate
**MailMind** Google Calendar, and summarizes your mail for any time window.
Runs on your phone (PWA), as a desktop widget (Tauri) and as an Android
home-screen widget (Glance).

Everything runs on free tiers: Google Apps Script, the Gemini API free tier and
GitHub Pages. This repository holds no secrets. The API token and Web App URL
live only in Apps Script's Script Properties and on your own devices.

- Setup: [docs/SETUP.md](docs/SETUP.md)
- How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

| Phase | Status |
|---|---|
| 1. Backend skeleton: Gmail reading, filtering, cleaning, labeling, logging | ✅ done |
| 2. AI event extraction + calendar (with dry run) | ✅ done |
| 3. Summaries, caching, secured Web App API | ✅ done |
| 4. Phone app (PWA) on GitHub Pages | ✅ done |
| 5. Tauri desktop widget | ✅ done |
| 6. Android Glance widget (optional) | 🔨 built, awaiting your test |

```powershell
npm test                 # every test (backend + app)
npm run dev              # phone app on http://localhost:5173
cd backend
npm run push             # typecheck + test + build + upload to Apps Script
npm run api -- status    # call your deployed API
npm run api -- link      # QR code that connects your phone
```
