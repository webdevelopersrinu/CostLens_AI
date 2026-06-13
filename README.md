# CostLens AI — HR Cost Intelligence Engine

> Know what your meetings are *actually* costing you — in real time.

CostLens AI connects to **Google Calendar**, uses **AI (Gemini)** to attribute each meeting to a project, computes the **real HR cost** of that time from role-based rates, and presents it in a live **dashboard** with **anomaly detection**.

**Problem statement:** HR Cost Intelligence Engine (React Hyderabad × Masters' Union AI Buildathon)

```
Google Calendar  →  AI Project Attribution  →  Cost Engine  →  Dashboard + Anomalies
```

---

## 📸 Screenshots

**Dashboard — KPIs, cost-per-project (with ▲▼ deltas), team donut**
![Dashboard](screenshots/dashboard.png)

**Charts — cost per project, cost by team, daily spend stacked by project**
![Analysis](screenshots/analyze.png)

---

## ✨ Features

- 🔗 **Real Google Calendar integration** — OAuth2 + full CRUD (insert / fetch / update / delete)
- 🤖 **AI project attribution** — Gemini infers project + confidence; keyword fallback if AI is unavailable
- 💰 **Cost engine** — `cost = duration × Σ(attendee role hourly rate)`, grouped by project / team / day
- 📊 **Dashboard** — KPIs, cost-per-project bar chart with ▲▼ deltas, stacked daily-spend area, team donut, drill-down table
- ⚠️ **Anomaly detection** — unattributed, high-cost, and oversized meetings
- 🔒 **Privacy-first** — role-based rates only, never individual salaries

---

## 🧱 Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React, Vite, Recharts |
| Backend | Node.js, Express |
| AI | Google Gemini (`gemini-2.0-flash`) + keyword fallback |
| Calendar | Google Calendar API (`googleapis`), OAuth 2.0 |
| Storage | JSON files (no DB required for MVP) |

---

## 🚀 Setup

### 1. Prerequisites
- Node.js 18+
- A Google account
- A Google Cloud project with **Google Calendar API** enabled and an **OAuth Client ID** (Web app), redirect URI: `http://localhost:3000/oauth2callback`
- (Optional) A **Gemini API key** from https://aistudio.google.com/app/apikey

### 2. Backend
```bash
cd backend
npm install
cp .env.example .env     # then fill in your credentials
npm start                # starts the API on http://localhost:3000
```

`.env`:
```env
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
PORT=3000
GEMINI_API_KEY=your_gemini_key      # optional; keyword fallback used if blank/invalid
GEMINI_MODEL=gemini-2.0-flash
```

### 3. Connect your calendar (once)
Open **http://localhost:3000/connect** in a browser → log in → Allow.

### 4. Frontend
```bash
cd frontend
npm install
npm run dev              # http://localhost:5173
```

Open **http://localhost:5173**.

---

## 🧪 Demo data (test scripts)

Seed a realistic **July 2026** schedule (4 projects, weekdays only) into your calendar:

```bash
cd backend
node scripts/insert.test.js   # create ~28-34 meetings
node scripts/fetch.test.js    # list them
node scripts/update.test.js   # reschedule a few
node scripts/delete.test.js   # clean up
```

---

## 🔌 API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/connect` | OAuth login (browser) |
| GET | `/api/status` | Connected accounts |
| GET | `/api/events?from=&to=` | Fetch events in a date range |
| POST | `/api/events` | Insert an event |
| POST | `/api/events/bulk` | Insert many |
| PATCH | `/api/events/:id` | Update an event |
| DELETE | `/api/events/:id` | Delete an event |
| GET | `/api/analyze?from=&to=` | **Full pipeline:** fetch → AI attribution → cost → anomalies |

Example:
```bash
curl "http://localhost:3000/api/analyze?from=2026-07-01&to=2026-07-31"
```

---

## ⚙️ Configuration

- **Roles & rates / employees:** `backend/data/employees.json`
- **Projects & keywords:** `backend/data/projects.json`

Both are admin-editable JSON (no payroll integration required).

---

## 🔐 Security

- `.env`, tokens, and secrets are git-ignored — **never commit API keys**.
- Costs are derived from role bands, so individual salaries are never exposed in shared views.

---

## 👤 Author

**Srinu Desetti** — [Portfolio](https://srinudesetti.in/) · [LinkedIn](https://www.linkedin.com/in/srinu-desetti/) · [Blog](https://blog.srinudesetti.in/)

Built for the **React Hyderabad × Masters' Union AI Buildathon**.
