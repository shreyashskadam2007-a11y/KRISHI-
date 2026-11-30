# KRISHI.AI — prototype (voice-first crop damage reporting)

**Prototype only.** Reports are prepared for review. Nothing is submitted to any government portal, no compensation is
guaranteed, and sample schemes/records are illustrative or fictional. No AI model is connected.

## Run (Windows, VS Code)
Prerequisite: **Node.js 22.13 or newer** (LTS 22.x or 24.x from https://nodejs.org). Uses the built-in `node:sqlite`; there is nothing to `npm install`.
1. Unzip `KRISHI-AI.zip`. In VS Code: File > Open Folder > select the `krishi-ai` folder.
2. Open a terminal: Terminal > New Terminal (PowerShell or Command Prompt).
3. Check Node: `node -v` (must print v22.13 or higher).
4. Optional config: `copy .env.example .env`
5. Start: `npm start`, then open http://localhost:3000 in Chrome or Edge.
6. Tests (optional, use a second terminal or stop the server first): `npm test`
Stop the server with Ctrl+C. If port 3000 is busy, set `PORT=3001` in `.env`.
macOS/Linux: same, with `cp .env.example .env`.
Voice and GPS work on `localhost` (or HTTPS) only; allow the microphone when asked.

## Demo access (testing only)
Admin: `admin` / `demo123` (change via `ADMIN_USER` / `ADMIN_PASS` in `.env`).

## Structure
`server.js` API + static server (http, SQLite) · `schemes.json` illustrative schemes · `public/index.html` the whole UI
(vanilla JS, mr/hi/en) · `test.js` API test · `data/krishi.db` SQLite file (created on first run, git-ignored) · `uploads/` photos.

## Notes
- **Database:** SQLite, persists across restarts. 5 clearly fictional `SAMPLE-100x` records are seeded (Pune, Dharashiv, Solapur, Nashik).
- **Privacy:** no bank/insurance numbers are collected, only "insured: yes/no/not sure". Request bodies are never logged.
- **Photos:** JPEG/PNG/WebP, max 3, max 4 MB each, content checked by magic bytes, stored under random filenames. They are
  served by unguessable URL, not authenticated: add auth before any real use.
- **PDF:** "Download PDF" opens the browser's print dialog on a structured report page; choose *Save as PDF*. This keeps Devanagari text correct.
- **Voice guidance:** the assistant speaks every reply, asks "shall I proceed? yes/no" after the problem is described, then asks each detail one by one (village, taluka, district, area, damage %, date, name, mobile), and reads out instructions on each form step (🔊 button repeats them). "Listen automatically" re-opens the mic after each question. Spoken replies need a voice for the language; if Marathi is missing the Hindi voice is used. Chrome/Edge on Windows work best; add voices in Windows Settings > Time & language > Speech.
- **Assistant:** deterministic keyword/number parser (Marathi/Hindi/English). Voice uses the browser Web Speech API (Chrome/Edge/Safari);
  unsupported browsers or denied permission fall back to typing.
- **Maps:** no map service is configured; GPS coordinates plus an OpenStreetMap link are shown.
- **"Verified" in admin stats** = Field Inspection + Under Review. "Pending" = Submitted + Verification.

## Needs credentials / official data for real use
Real AI (server-side `AI_API_KEY`, not wired up), photo assessment, embedded maps (e.g. Google/Mapbox key), real scheme data and
portal integration (official APIs/approval), SMS/OTP for mobile verification, proper admin authentication, HTTPS.
