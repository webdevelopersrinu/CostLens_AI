// ============================================================
//  ANOMALY DETECTION (simple, explainable rules — no AI)
// ============================================================
import { UNATTRIBUTED } from "./attribution.js";

export function detectAnomalies(meetings, summary) {
  const flags = [];
  const avg = meetings.length
    ? meetings.reduce((s, m) => s + m.meetingCost, 0) / meetings.length
    : 0;
  const highThreshold = avg * 2.5;

  for (const m of meetings) {
    if (m.project === UNATTRIBUTED || m.needsReview) {
      flags.push({
        type: "no_attribution", severity: "medium", meetingId: m.id, title: m.title,
        reason: `Low/empty project attribution (confidence ${m.confidence}). Needs human review.`,
      });
    }
    if (highThreshold > 0 && m.meetingCost > highThreshold) {
      flags.push({
        type: "high_cost", severity: "high", meetingId: m.id, title: m.title,
        reason: `Costs ₹${m.meetingCost} — over 2.5x the average meeting (₹${avg.toFixed(0)}).`,
      });
    }
    if ((m.attendees?.length || 0) >= 8) {
      flags.push({
        type: "large_meeting", severity: "low", meetingId: m.id, title: m.title,
        reason: `${m.attendees.length} attendees — large meetings compound cost.`,
      });
    }
  }
  return flags;
}
