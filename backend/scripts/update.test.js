// ============================================================
//  UPDATE TEST  →  node scripts/update.test.js
//  Reads saved July event IDs and updates a few of them:
//  renames them to "[RESCHEDULED]" and pushes them 1 hour later.
//  Proves the PATCH /api/events/:id operation.
// ============================================================
import { loadEvents, saveEvents, apiCall, randInt } from "./config.js";

async function run() {
  const events = loadEvents();
  if (events.length === 0) {
    console.log("\n(no saved events — run insert.test.js first)\n");
    return;
  }

  // Update up to 3 random meetings.
  const count = Math.min(3, events.length);
  const picks = [...events].sort(() => Math.random() - 0.5).slice(0, count);

  console.log(`\n✏️  Updating ${count} meetings...\n`);

  for (const ev of picks) {
    // Push start +1 hour, keep a 1-hour duration, mark the title.
    const start = new Date(ev.start);
    start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const newTitle = `[RESCHEDULED] ${ev.title}`;

    try {
      const res = await apiCall("PATCH", `/api/events/${ev.id}`, {
        title: newTitle,
        start: start.toISOString(),
        end: end.toISOString(),
      });
      console.log(`   ~ ${res.updated.title}`);
      console.log(`       now: ${res.updated.start}`);
      // Reflect change in the saved file.
      ev.title = res.updated.title;
      ev.start = res.updated.start;
    } catch (err) {
      console.error(`   ✗ Failed to update ${ev.title} — ${err.message}`);
    }
  }

  saveEvents(events);
  console.log(`\n✅ Updated ${count} meetings. Check your calendar / run fetch.test.js\n`);
}

run().catch((e) => {
  console.error("\n❌ Error:", e.message);
  console.error("   Is the backend running?  ->  node api.js");
  process.exit(1);
});
