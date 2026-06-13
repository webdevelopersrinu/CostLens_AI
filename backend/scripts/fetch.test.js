// ============================================================
//  FETCH TEST  →  node scripts/fetch.test.js
//  Fetches July 2026 from the calendar and prints a clean table.
// ============================================================
import { YEAR, MONTH, apiCall } from "./config.js";

function pad(n) { return String(n).padStart(2, "0"); }

function hours(start, end) {
  const h = (new Date(end) - new Date(start)) / 3.6e6;
  return h.toFixed(1) + "h";
}

async function run() {
  const from = `${YEAR}-${pad(MONTH)}-01`;
  const last = new Date(YEAR, MONTH, 0).getDate();
  const to = `${YEAR}-${pad(MONTH)}-${last}`;

  console.log(`\n📥 Fetching events ${from} → ${to}...\n`);
  const data = await apiCall("GET", `/api/events?from=${from}&to=${to}`);

  if (data.count === 0) {
    console.log("   (no events found — run insert.test.js first)\n");
    return;
  }

  console.log(`   ${data.count} events for ${data.user}:\n`);
  console.log("   DATE        TIME    DUR    PEOPLE  TITLE");
  console.log("   " + "-".repeat(70));
  for (const e of data.events) {
    const d = new Date(e.start);
    const date = e.start.slice(0, 10);
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const dur = hours(e.start, e.end).padEnd(5);
    const people = String(e.attendees.length).padStart(2);
    console.log(`   ${date}  ${time}   ${dur}  ${people}      ${e.title}`);
  }
  console.log("");
}

run().catch((e) => {
  console.error("\n❌ Error:", e.message);
  console.error("   Is the backend running?  ->  node api.js");
  process.exit(1);
});
