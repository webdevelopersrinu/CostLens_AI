// ============================================================
//  INSERT TEST  →  node scripts/insert.test.js
//  Generates a realistic July 2026 schedule (weekdays only,
//  weekends skipped) for Projects Atlas / Orion / Nova / Helix
//  and inserts every meeting into your real Google Calendar.
//  Saves created event IDs to july-events.json for update/delete.
// ============================================================
import {
  YEAR, MONTH, PROJECTS, MEETING_TYPES, DURATIONS,
  rand, randInt, pickAttendees, saveEvents, apiCall,
} from "./config.js";

function pad(n) {
  return String(n).padStart(2, "0");
}

// Build a local ISO-ish datetime string (no timezone => server applies local).
function dateTime(day, hour, minute = 0) {
  return `${YEAR}-${pad(MONTH)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00`;
}

// Generate the whole month's meetings (skipping Sat/Sun).
function generateSchedule() {
  const meetings = [];
  const daysInMonth = new Date(YEAR, MONTH, 0).getDate(); // last day of July

  for (let day = 1; day <= daysInMonth; day++) {
    const weekday = new Date(YEAR, MONTH - 1, day).getDay(); // 0=Sun, 6=Sat
    if (weekday === 0 || weekday === 6) continue; // skip weekends (leaves)

    // 1–2 meetings per working day.
    const meetingsToday = randInt(1, 2);
    const usedHours = new Set();

    for (let i = 0; i < meetingsToday; i++) {
      let hour = randInt(9, 16);
      while (usedHours.has(hour)) hour = randInt(9, 16); // avoid same-hour clashes
      usedHours.add(hour);

      const project = rand(PROJECTS);
      const type = rand(MEETING_TYPES);
      const durH = rand(DURATIONS);
      const endMinutes = (hour * 60) + Math.round(durH * 60);
      const endHour = Math.floor(endMinutes / 60);
      const endMin = endMinutes % 60;

      meetings.push({
        title: `${project} - ${type}`,
        start: dateTime(day, hour, 0),
        end: dateTime(day, endHour, endMin),
        attendees: pickAttendees(),
        _project: project,
        _durH: durH,
      });
    }
  }
  return meetings;
}

async function run() {
  console.log(`\n📅 Generating July ${YEAR} schedule (weekdays only)...\n`);
  const schedule = generateSchedule();
  console.log(`   Generated ${schedule.length} meetings across 4 projects.\n`);
  console.log(`⬆️  Inserting into your Google Calendar...\n`);

  const created = [];
  for (const m of schedule) {
    try {
      const res = await apiCall("POST", "/api/events", {
        title: m.title,
        start: m.start,
        end: m.end,
        attendees: m.attendees,
      });
      created.push({
        id: res.created.id,
        title: res.created.title,
        start: res.created.start,
        project: m._project,
      });
      console.log(`   + ${m.start.slice(0, 10)}  ${m.title}  (${m.attendees.length} people)`);
    } catch (err) {
      console.error(`   ✗ Failed: ${m.title} — ${err.message}`);
    }
  }

  saveEvents(created);

  // Quick per-project tally.
  const byProject = {};
  for (const c of created) byProject[c.project] = (byProject[c.project] || 0) + 1;

  console.log(`\n✅ Inserted ${created.length} meetings. Saved IDs to july-events.json`);
  console.log(`   Breakdown:`);
  for (const [p, n] of Object.entries(byProject)) console.log(`     ${p}: ${n}`);
  console.log(`\n   Next: node scripts/fetch.test.js  (see them)\n`);
}

run().catch((e) => {
  console.error("\n❌ Error:", e.message);
  console.error("   Is the backend running?  ->  node api.js");
  process.exit(1);
});
