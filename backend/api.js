// ============================================================
//  CALENDAR REST API  (backend only — test with curl)
//
//  Operations:
//   1. Connect      GET  /connect            (browser, one-time login)
//   2. Status       GET  /api/status
//   3. Fetch range  GET  /api/events?from=YYYY-MM-DD&to=YYYY-MM-DD
//   4. Insert one   POST /api/events
//   5. Insert many  POST /api/events/bulk
//   6. Delete one   DELETE /api/events/:id
//
//  Run:  node api.js
// ============================================================
import "dotenv/config";
import express from "express";
import {
  getAuthUrl,
  handleCallback,
  listConnectedUsers,
  getCalendarForUser,
} from "./src/googleAuth.js";
import { tagAll } from "./src/attribution.js";
import { costAll, summarize } from "./src/cost.js";
import { detectAnomalies } from "./src/anomaly.js";

const app = express();
app.use(express.json());

// Resolve which connected account to act on.
// Pass ?user=email to target a specific one; defaults to the first connected.
function resolveUser(req) {
  const users = listConnectedUsers();
  if (users.length === 0) return null;
  const requested = req.query.user || req.body?.user;
  if (requested && users.includes(requested)) return requested;
  return users[0];
}

// Turn a Google event into a clean, flat shape.
function simplify(e) {
  return {
    id: e.id,
    title: e.summary || "(no title)",
    description: e.description || "",
    start: e.start?.dateTime || e.start?.date || null,
    end: e.end?.dateTime || e.end?.date || null,
    attendees: (e.attendees || []).map((a) => a.email).filter(Boolean),
    htmlLink: e.htmlLink,
  };
}

// ---------- 1. CONNECT (OAuth — browser only, one time) ----------
app.get("/connect", (req, res) => res.redirect(getAuthUrl()));

app.get("/oauth2callback", async (req, res) => {
  try {
    const email = await handleCallback(req.query.code);
    res.send(`✅ Connected: ${email}. You can close this tab and use the API with curl.`);
  } catch (err) {
    res.status(500).send("OAuth error: " + err.message);
  }
});

// ---------- 2. STATUS ----------
app.get("/api/status", (req, res) => {
  res.json({ ok: true, connectedUsers: listConnectedUsers() });
});

// ---------- 3. FETCH events in a date range ----------
// GET /api/events?from=2026-06-01&to=2026-06-30
app.get("/api/events", async (req, res) => {
  const user = resolveUser(req);
  if (!user) return res.status(400).json({ error: "No connected account. Visit /connect first." });

  // Default range = current month if not provided.
  const now = new Date();
  const from = req.query.from
    ? new Date(req.query.from + "T00:00:00")
    : new Date(now.getFullYear(), now.getMonth(), 1);
  const to = req.query.to
    ? new Date(req.query.to + "T23:59:59")
    : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  try {
    const calendar = getCalendarForUser(user);
    const result = await calendar.events.list({
      calendarId: "primary",
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
    });
    const events = (result.data.items || []).map(simplify);
    res.json({
      user,
      range: { from: from.toISOString(), to: to.toISOString() },
      count: events.length,
      events,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- 3b. ANALYZE: fetch -> AI attribution -> cost -> anomalies ----------
// GET /api/analyze?from=2026-07-01&to=2026-07-31
app.get("/api/analyze", async (req, res) => {
  const user = resolveUser(req);
  if (!user) return res.status(400).json({ error: "No connected account. Visit /connect first." });

  const now = new Date();
  const from = req.query.from
    ? new Date(req.query.from + "T00:00:00")
    : new Date(now.getFullYear(), now.getMonth(), 1);
  const to = req.query.to
    ? new Date(req.query.to + "T23:59:59")
    : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  try {
    // 1. Fetch calendar events.
    const calendar = getCalendarForUser(user);
    const result = await calendar.events.list({
      calendarId: "primary",
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
    });

    // Normalize, ensuring attendees + duration are present.
    const raw = (result.data.items || []).map((e) => {
      const start = e.start?.dateTime || e.start?.date;
      const end = e.end?.dateTime || e.end?.date;
      const attendees = (e.attendees || []).map((a) => a.email).filter(Boolean);
      if (e.organizer?.email && !attendees.includes(e.organizer.email)) attendees.push(e.organizer.email);
      if (attendees.length === 0) attendees.push(user);
      return {
        id: e.id,
        title: e.summary || "(no title)",
        description: e.description || "",
        start,
        end,
        durationHours: start && end ? Number(((new Date(end) - new Date(start)) / 3.6e6).toFixed(2)) : 0,
        attendees,
      };
    });

    // 2. AI attribution (Gemini + keyword fallback).
    const { tagged, aiError } = await tagAll(raw);

    // 3. Cost calc.
    const costed = costAll(tagged);

    // 4. Summary + anomalies.
    const summary = summarize(costed);
    const anomalies = detectAnomalies(costed, summary);

    res.json({
      user,
      range: { from: from.toISOString(), to: to.toISOString() },
      attributionEngine: aiError ? `keyword-fallback (Gemini failed: ${aiError})` : "gemini",
      summary,
      anomalies,
      meetings: costed,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- 4. INSERT one event ----------
// POST /api/events
// body: { "title": "...", "start": "2026-06-20T10:00:00", "end": "2026-06-20T11:00:00",
//         "attendees": ["a@x.com"], "description": "..." }
app.post("/api/events", async (req, res) => {
  const user = resolveUser(req);
  if (!user) return res.status(400).json({ error: "No connected account. Visit /connect first." });

  const { title, start, end, attendees = [], description = "" } = req.body || {};
  if (!title || !start || !end)
    return res.status(400).json({ error: "title, start and end are required." });

  try {
    const calendar = getCalendarForUser(user);
    const result = await calendar.events.insert({
      calendarId: "primary",
      requestBody: {
        summary: title,
        description,
        start: { dateTime: new Date(start).toISOString() },
        end: { dateTime: new Date(end).toISOString() },
        attendees: attendees.map((e) => ({ email: e })),
      },
    });
    res.status(201).json({ user, created: simplify(result.data) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- 5. INSERT many events ----------
// POST /api/events/bulk
// body: { "events": [ {title,start,end,attendees}, ... ] }
app.post("/api/events/bulk", async (req, res) => {
  const user = resolveUser(req);
  if (!user) return res.status(400).json({ error: "No connected account. Visit /connect first." });

  const events = req.body?.events;
  if (!Array.isArray(events) || events.length === 0)
    return res.status(400).json({ error: "Provide a non-empty 'events' array." });

  try {
    const calendar = getCalendarForUser(user);
    const created = [];
    for (const ev of events) {
      const result = await calendar.events.insert({
        calendarId: "primary",
        requestBody: {
          summary: ev.title,
          description: ev.description || "",
          start: { dateTime: new Date(ev.start).toISOString() },
          end: { dateTime: new Date(ev.end).toISOString() },
          attendees: (ev.attendees || []).map((e) => ({ email: e })),
        },
      });
      created.push(simplify(result.data));
    }
    res.status(201).json({ user, insertedCount: created.length, created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- 5b. UPDATE one event by id ----------
// PATCH /api/events/:id
// body: any of { title, start, end, attendees, description }
app.patch("/api/events/:id", async (req, res) => {
  const user = resolveUser(req);
  if (!user) return res.status(400).json({ error: "No connected account. Visit /connect first." });

  const { title, start, end, attendees, description } = req.body || {};
  const patch = {};
  if (title !== undefined) patch.summary = title;
  if (description !== undefined) patch.description = description;
  if (start !== undefined) patch.start = { dateTime: new Date(start).toISOString() };
  if (end !== undefined) patch.end = { dateTime: new Date(end).toISOString() };
  if (attendees !== undefined) patch.attendees = attendees.map((e) => ({ email: e }));

  if (Object.keys(patch).length === 0)
    return res.status(400).json({ error: "Provide at least one field to update." });

  try {
    const calendar = getCalendarForUser(user);
    const result = await calendar.events.patch({
      calendarId: "primary",
      eventId: req.params.id,
      requestBody: patch,
    });
    res.json({ user, updated: simplify(result.data) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- 6. DELETE one event by id ----------
// DELETE /api/events/:id
app.delete("/api/events/:id", async (req, res) => {
  const user = resolveUser(req);
  if (!user) return res.status(400).json({ error: "No connected account. Visit /connect first." });

  try {
    const calendar = getCalendarForUser(user);
    await calendar.events.delete({ calendarId: "primary", eventId: req.params.id });
    res.json({ user, deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  CALENDAR REST API → http://localhost:${PORT}\n`);
  console.log(`  STEP 1 (browser, once): http://localhost:${PORT}/connect`);
  console.log(`  Then test with curl:`);
  console.log(`    GET    /api/status`);
  console.log(`    GET    /api/events?from=2026-06-01&to=2026-06-30`);
  console.log(`    GET    /api/analyze?from=2026-07-01&to=2026-07-31  (AI cost analysis)`);
  console.log(`    POST   /api/events           (body: title,start,end,attendees)`);
  console.log(`    POST   /api/events/bulk      (body: {events:[...]})`);
  console.log(`    PATCH  /api/events/:id       (body: any of title,start,end,attendees)`);
  console.log(`    DELETE /api/events/:id\n`);
});
