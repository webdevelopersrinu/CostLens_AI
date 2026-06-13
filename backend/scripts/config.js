// ============================================================
//  Shared config + helpers for the July test scripts.
//  Used by insert / fetch / update / delete scripts.
// ============================================================
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Where insert.test.js saves the created event IDs.
export const SAVE_FILE = path.join(__dirname, "july-events.json");

// API base — the running backend (node api.js).
export const API = process.env.API_BASE || "http://localhost:3000";

// The month we generate data for.
export const YEAR = 2026;
export const MONTH = 7; // July (1-based)

// The 4 projects (real-looking names).
export const PROJECTS = [
  "Project Atlas",  // Cloud Migration
  "Project Orion",  // Mobile App
  "Project Nova",   // Payments Revamp
  "Project Helix",  // Analytics Platform
];

// Meeting types that get appended to a project name.
export const MEETING_TYPES = [
  "Sprint Planning",
  "Daily Standup",
  "Design Review",
  "Client Call",
  "Architecture Sync",
  "Bug Triage",
  "Sprint Retro",
  "Demo",
];

// The team (matches data/employees.json).
export const EMPLOYEES = [
  "webdeveloper.srinu9@gmail.com",
  "emp1@test.com",
  "emp2@test.com",
  "emp3@test.com",
  "emp4@test.com",
];

// Possible meeting durations in hours.
export const DURATIONS = [0.5, 1, 1.5, 2];

// ---------- helpers ----------
export const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

// Pick N unique random attendees (always includes the owner).
export function pickAttendees() {
  const owner = EMPLOYEES[0];
  const others = EMPLOYEES.slice(1);
  const count = randInt(1, others.length);
  const shuffled = [...others].sort(() => Math.random() - 0.5).slice(0, count);
  return [owner, ...shuffled];
}

// Save / load created event IDs.
export function saveEvents(events) {
  fs.writeFileSync(SAVE_FILE, JSON.stringify(events, null, 2), "utf-8");
}
export function loadEvents() {
  try {
    return JSON.parse(fs.readFileSync(SAVE_FILE, "utf-8"));
  } catch {
    return [];
  }
}

// Small fetch wrapper that throws on error.
export async function apiCall(method, pathName, body) {
  const res = await fetch(`${API}${pathName}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${method} ${pathName} failed (${res.status})`);
  return data;
}
