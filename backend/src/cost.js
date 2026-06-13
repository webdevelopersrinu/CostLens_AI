// ============================================================
//  COST ENGINE (pure math, no AI)
//  meetingCost = durationHours * sum(hourly rate of each attendee)
// ============================================================
import { readJson } from "./store.js";

function rateLookup() {
  const cfg = readJson("employees.json", { roles: {}, employees: [], defaultRole: null });
  const roleRate = cfg.roles || {};
  const defaultRate = roleRate[cfg.defaultRole] || 0;
  const byEmail = {};
  for (const e of cfg.employees || []) {
    byEmail[e.email.toLowerCase()] = { ...e, rate: roleRate[e.role] ?? defaultRate };
  }
  return { byEmail, defaultRate };
}

function durationHours(m) {
  if (m.durationHours != null) return m.durationHours;
  if (m.start && m.end) return Math.max(0, (new Date(m.end) - new Date(m.start)) / 3.6e6);
  return 0;
}

export function costMeeting(m) {
  const { byEmail, defaultRate } = rateLookup();
  const hrs = Number(durationHours(m).toFixed(2));
  const attendeeCosts = (m.attendees || []).map((email) => {
    const emp = byEmail[email.toLowerCase()];
    const rate = emp ? emp.rate : defaultRate;
    return {
      email,
      name: emp?.name || email,
      role: emp?.role || "Unknown",
      team: emp?.team || "Unknown",
      rate,
      cost: Number((rate * hrs).toFixed(2)),
    };
  });
  const meetingCost = Number(attendeeCosts.reduce((s, a) => s + a.cost, 0).toFixed(2));
  return { ...m, durationHours: hrs, attendeeCosts, meetingCost };
}

export function costAll(meetings) {
  return meetings.map(costMeeting);
}

export function summarize(meetings) {
  const round = (x) => Number(x.toFixed(2));
  const byProject = {}, byTeam = {};
  let total = 0;
  for (const m of meetings) {
    total += m.meetingCost;
    const p = (byProject[m.project] ||= { project: m.project, cost: 0, meetings: 0, hours: 0 });
    p.cost += m.meetingCost; p.meetings += 1; p.hours += m.durationHours;
    for (const a of m.attendeeCosts) {
      const t = (byTeam[a.team] ||= { team: a.team, cost: 0 });
      t.cost += a.cost;
    }
  }
  return {
    totalCost: round(total),
    totalMeetings: meetings.length,
    byProject: Object.values(byProject)
      .map((p) => ({ ...p, cost: round(p.cost), hours: round(p.hours) }))
      .sort((a, b) => b.cost - a.cost),
    byTeam: Object.values(byTeam)
      .map((t) => ({ ...t, cost: round(t.cost) }))
      .sort((a, b) => b.cost - a.cost),
  };
}
