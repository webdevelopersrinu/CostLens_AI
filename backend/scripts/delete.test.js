// ============================================================
//  DELETE TEST  →  node scripts/delete.test.js
//  Reads saved July event IDs and deletes ALL of them,
//  cleaning your calendar back to its original state.
// ============================================================
import { loadEvents, saveEvents, apiCall } from "./config.js";

async function run() {
  const events = loadEvents();
  if (events.length === 0) {
    console.log("\n(no saved events to delete — nothing to do)\n");
    return;
  }

  console.log(`\n🗑️  Deleting ${events.length} July meetings...\n`);

  let deleted = 0;
  const failed = [];
  for (const ev of events) {
    try {
      await apiCall("DELETE", `/api/events/${ev.id}`);
      deleted++;
      console.log(`   - ${ev.title}`);
    } catch (err) {
      failed.push(`${ev.title}: ${err.message}`);
    }
  }

  // Clear the save file (keep only the ones that failed to delete).
  if (failed.length === 0) {
    saveEvents([]);
  }

  console.log(`\n✅ Deleted ${deleted} meetings.`);
  if (failed.length) {
    console.log(`   ⚠️ ${failed.length} failed:`);
    failed.forEach((f) => console.log(`     ${f}`));
  } else {
    console.log(`   Calendar is clean. july-events.json reset.`);
  }
  console.log("");
}

run().catch((e) => {
  console.error("\n❌ Error:", e.message);
  console.error("   Is the backend running?  ->  node api.js");
  process.exit(1);
});
