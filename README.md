# ICOC Daet Website — Frontend + Backend

```
frontend/   static site  -> deploy to Netlify
backend/    Express API  -> deploy to Render
netlify.toml, render.yaml
```

## Ano ang bago
- `/api/events`, `/api/schedule` — kinukuha na ng website sa backend (fallback: Google Sheets kapag down ang backend).
- `/api/contact` — nase-save ang messages sa database + email notification (SMTP). Fallback: EmailJS.
- `/admin/` — admin page para mag-add/edit/delete ng events, schedule, at basahin ang messages (gamit ang `ADMIN_TOKEN`).

## 1. Deploy backend sa Render
1. I-push ang buong folder na ito sa GitHub.
2. Render → **New → Blueprint** → piliin ang repo (nababasa ang `render.yaml`; gagawa ng web service + Postgres).
3. Ilagay ang env vars: `CORS_ORIGIN` (Netlify URL mo), `SMTP_USER`, `SMTP_PASS` (Gmail App Password), `MAIL_TO`.
4. Kunin ang `ADMIN_TOKEN` sa Render → Environment (auto-generated).
5. Subukan: `https://<service>.onrender.com/api/health`

> Free Render: natutulog ang service pagkatapos ng 15 min (mabagal ang unang request), at ang free Postgres ay nag-e-expire pagkalipas ng 30 araw. Para sa pangmatagalan, mag-upgrade ng DB o gumamit ng ibang Postgres (Neon/Supabase) at ilagay ang URL sa `DATABASE_URL`.

## 2. Deploy frontend sa Netlify
1. Palitan ang URL sa `netlify.toml` (`icoc-daet-api.onrender.com`) ng totoong Render URL mo.
2. Netlify → **Add new site → Import from Git** → piliin ang repo. (publish dir = `frontend`, walang build command.)
3. Tapos na — gumagana ang `/api/*` bilang proxy papunta sa Render.

Alternatibo: ilagay ang buong Render URL sa `frontend/js/config.js` (`API_BASE`) at i-set ang `CORS_ORIGIN`.

## 3. I-import ang lumang events mula sa Google Sheet (isang beses)
```
cd backend
DATABASE_URL=<render external db url> npm run import-sheet
```
O mag-add na lang sa `/admin/`.

## Local na pagtakbo
```
cd backend && npm install
ADMIN_TOKEN=test npm run dev          # http://localhost:3000, data sa backend/data/db.json
```
Para sa frontend, i-serve ang `frontend/` (hal. `npx serve frontend`) at ilagay `API_BASE: "http://localhost:3000"` sa `js/config.js`.

## API
| Method | Path | Auth |
|---|---|---|
| GET | /api/health, /api/events, /api/schedule | — |
| POST | /api/contact (5 per 15 min / IP) | — |
| POST/PUT/DELETE | /api/events[/:id], /api/schedule[/:id] | Bearer ADMIN_TOKEN |
| GET/DELETE | /api/messages[/:id] | Bearer ADMIN_TOKEN |

Format ng date: `YYYY-MM-DD`.
