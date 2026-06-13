// ============================================================
//  AI PROJECT ATTRIBUTION
//  Primary: Gemini reads each meeting (title + desc + attendees)
//           and infers the project + a confidence score.
//  Fallback: keyword matching when Gemini is unavailable/unsure.
// ============================================================
import { readJson } from "./store.js";

export const UNATTRIBUTED = "Unattributed";

// ---------- keyword fallback (no AI) ----------
function keywordTag(meeting, projects) {
  const hay = `${meeting.title} ${meeting.description || ""}`.toLowerCase();
  let best = { project: UNATTRIBUTED, score: 0 };
  for (const p of projects) {
    for (const kw of p.keywords || []) {
      if (hay.includes(kw.toLowerCase())) {
        const score = Math.min(0.9, 0.55 + kw.length / 40);
        if (score > best.score) best = { project: p.name, score };
      }
    }
  }
  return { project: best.project, confidence: Number(best.score.toFixed(2)), method: "keyword" };
}

// ---------- Gemini batch call ----------
async function geminiTag(meetings, projects) {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  if (!key) throw new Error("No GEMINI_API_KEY");

  const projectList = projects
    .map((p) => `- ${p.name}: ${p.description || ""}`)
    .join("\n");

  const meetingList = meetings
    .map((m, i) => `${i}. title="${m.title}" | attendees=${(m.attendees || []).join(", ")} | desc="${(m.description || "").slice(0, 120)}"`)
    .join("\n");

  const prompt = `You are an HR cost analyst. Assign each meeting to ONE project from this list (or "Unattributed" if none fits).

PROJECTS:
${projectList}

MEETINGS:
${meetingList}

For each meeting return its index, the chosen project name (EXACTLY as written above, or "Unattributed"), and a confidence between 0 and 1.
Respond with ONLY a JSON array, no markdown, like:
[{"index":0,"project":"Project Atlas","confidence":0.92}, ...]`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
  const cleaned = text.replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(cleaned);

  // Map index -> {project, confidence}
  const map = {};
  for (const row of parsed) {
    map[row.index] = {
      project: row.project || UNATTRIBUTED,
      confidence: Number(row.confidence ?? 0),
      method: "gemini",
    };
  }
  return map;
}

// ---------- main entry ----------
export async function tagAll(meetings) {
  const { projects } = readJson("projects.json", { projects: [] });
  let aiMap = null;
  let aiError = null;

  try {
    aiMap = await geminiTag(meetings, projects);
  } catch (err) {
    aiError = err.message; // fall back to keywords
  }

  const tagged = meetings.map((m, i) => {
    let result = aiMap?.[i];
    // Fall back to keyword if AI missing this one or low confidence.
    if (!result || result.confidence < 0.4) {
      const kw = keywordTag(m, projects);
      // prefer keyword only if it found something better
      if (!result || kw.confidence > (result.confidence || 0)) result = kw;
    }
    const project = result.project || UNATTRIBUTED;
    const confidence = Number((result.confidence || 0).toFixed(2));
    return {
      ...m,
      project,
      confidence,
      method: result.method,
      needsReview: project === UNATTRIBUTED || confidence < 0.6,
    };
  });

  return { tagged, aiError };
}
