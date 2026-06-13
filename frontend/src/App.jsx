import { useEffect, useState, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, AreaChart, Area, Customized,
} from "recharts";

// JasperSoft-inspired palette: deep purple, lavender, teal, light blue
const PALETTE = ["#5b4a9f", "#b9a4dd", "#2fbdb0", "#9bd0e8", "#7659b0", "#f4a261"];
const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const inrShort = (n) =>
  n >= 1e5 ? "₹" + (n / 1e5).toFixed(1) + "L" : n >= 1000 ? "₹" + (n / 1000).toFixed(0) + "k" : "₹" + n;

export default function App() {
  const [from, setFrom] = useState("2026-07-01");
  const [to, setTo] = useState("2026-07-31");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [selected, setSelected] = useState(null);
  const [projectFilter, setProjectFilter] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const res = await fetch(`/api/analyze?from=${from}&to=${to}`);
      const json = await res.json();
      if (json.error) setErr(json.error); else setData(json);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  }, [from, to]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        <div className="topbar">
          <div>
            <h1>Cost Intelligence</h1>
            <div className="crumb">Overview · {from} → {to}</div>
          </div>
          <div className="controls">
            <div className="date-field"><label>From</label>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="date-field"><label>To</label>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            <button className="btn" onClick={load}>↻ Refresh</button>
            <a className="btn btn-primary" href="/connect" target="_blank" rel="noreferrer">🔗 Connect</a>
          </div>
        </div>

        {loading && <div className="center"><div><div className="spinner" />Analyzing calendar with AI…</div></div>}

        {!loading && err && (
          <div className="center"><div className="empty-box">
            <h3 style={{ marginTop: 0 }}>Couldn't load data</h3>
            <p style={{ color: "var(--ink-2)", fontSize: 14 }}>{err}</p>
            <p style={{ color: "var(--ink-3)", fontSize: 13 }}>Run <code>node api.js</code> and connect a calendar.</p>
          </div></div>
        )}

        {!loading && !err && data && (
          <Dashboard data={data} selected={selected} setSelected={setSelected}
            projectFilter={projectFilter} setProjectFilter={setProjectFilter} />
        )}
      </main>
    </div>
  );
}

function Sidebar() {
  const items = [
    { ic: "📊", label: "Dashboard", active: true }, { ic: "📁", label: "Projects" },
    { ic: "👥", label: "Teams" }, { ic: "⚠️", label: "Anomalies" }, { ic: "⚙️", label: "Settings" },
  ];
  return (
    <aside className="sidebar">
      <div className="logo-row">
        <div className="logo">₹</div>
        <div><div className="name">CostLens AI</div><div className="tag">HR Cost Intelligence</div></div>
      </div>
      <div className="nav-label">Menu</div>
      {items.map((it) => (
        <div key={it.label} className={`nav-item ${it.active ? "active" : ""}`}><span className="ic">{it.ic}</span> {it.label}</div>
      ))}
      <div className="sidebar-foot">🔒 Privacy-safe: costs use role-based rates. Individual salaries are never exposed.</div>
    </aside>
  );
}

/* ---- custom layer: % delta badges between bars (JasperSoft arrow style) ---- */
function DeltaBadges({ xAxisMap, yAxisMap, series }) {
  const xa = xAxisMap && Object.values(xAxisMap)[0];
  const ya = yAxisMap && Object.values(yAxisMap)[0];
  if (!xa || !ya || !xa.scale.bandwidth) return null;
  const xs = xa.scale, ys = ya.scale, bw = xs.bandwidth();
  const els = [];
  for (let i = 0; i < series.length - 1; i++) {
    const a = series[i], b = series[i + 1];
    const ax = xs(a.project) + bw / 2, bx = xs(b.project) + bw / 2;
    const top = Math.min(ys(a.cost), ys(b.cost));
    const midX = (ax + bx) / 2, y = top - 16;
    const pct = a.cost ? Math.round(((b.cost - a.cost) / a.cost) * 100) : 0;
    const up = b.cost >= a.cost;
    const fill = up ? "#dcf5f2" : "#fde8e8", ink = up ? "#0e8c80" : "#dc2626";
    els.push(
      <g key={i}>
        <line x1={ax} y1={ys(a.cost) - 6} x2={midX} y2={y} stroke="#d9d4ea" strokeWidth={1} />
        <line x1={midX} y1={y} x2={bx} y2={ys(b.cost) - 6} stroke="#d9d4ea" strokeWidth={1} />
        <rect x={midX - 28} y={y - 12} width={56} height={22} rx={11} fill={fill} />
        <text x={midX} y={y + 3} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink}>
          {up ? "▲" : "▼"} {Math.abs(pct)}%
        </text>
      </g>
    );
  }
  return <g>{els}</g>;
}

function Dashboard({ data, selected, setSelected, projectFilter, setProjectFilter }) {
  const { summary, anomalies, meetings, attributionEngine } = data;
  const isAI = attributionEngine === "gemini";
  const avgCost = summary.totalMeetings ? Math.round(summary.totalCost / summary.totalMeetings) : 0;
  const totalHours = meetings.reduce((s, m) => s + m.durationHours, 0);
  const shown = projectFilter ? meetings.filter((m) => m.project === projectFilter) : meetings;
  const projNames = summary.byProject.map((p) => p.project);

  // stacked area: cost per project per day
  const dateMap = {};
  for (const m of meetings) {
    const d = (m.start || "").slice(0, 10); if (!d) continue;
    dateMap[d] ||= { date: d };
    dateMap[d][m.project] = (dateMap[d][m.project] || 0) + m.meetingCost;
  }
  const timeline = Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date))
    .map((row) => { const r = { date: row.date.slice(5) }; projNames.forEach((p) => (r[p] = row[p] || 0)); return r; });

  const colorOf = (p) => PALETTE[projNames.indexOf(p) % PALETTE.length];

  return (
    <>
      <div style={{ marginBottom: 18 }}>
        {isAI ? <span className="chip chip-ai">✨ AI attribution active (Gemini)</span>
          : <span className="chip chip-fallback">⚙️ Keyword fallback · add valid GEMINI key to enable AI</span>}
      </div>

      {/* KPI band */}
      <div className="kpis">
        <Kpi label="Total HR Cost" value={inr(summary.totalCost)} sub={`${summary.totalMeetings} meetings`} accent="#5b4a9f" />
        <Kpi label="Projects Tracked" value={summary.byProject.length} sub="Active workstreams" accent="#2fbdb0" />
        <Kpi label="Avg Cost / Meeting" value={inr(avgCost)} sub={`${totalHours.toFixed(0)} person-mtg hrs`} accent="#b9a4dd" />
        <Kpi label="Anomalies" value={anomalies.length} sub="Flagged for review" accent={anomalies.length ? "#dc2626" : "#16a34a"} />
      </div>

      {/* row: bar (with deltas) + donut */}
      <div className="grid grid-2">
        <div className="panel">
          <div className="panel-head">
            <h3>Cost per Project</h3>
            {projectFilter
              ? <button className="btn" style={{ padding: "5px 10px" }} onClick={() => setProjectFilter(null)}>✕ {projectFilter}</button>
              : <span className="sub">▲▼ shows change vs previous</span>}
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={summary.byProject} margin={{ top: 34, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1eff7" />
              <XAxis dataKey="project" tick={{ fill: "#5b5f7a", fontSize: 12, fontWeight: 500 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={inrShort} tick={{ fill: "#9a9db5", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => inr(v)} cursor={{ fill: "#faf9fd" }}
                contentStyle={{ borderRadius: 12, border: "1px solid #ebe9f3", boxShadow: "var(--shadow)", fontSize: 13 }} />
              <Bar dataKey="cost" radius={[8, 8, 0, 0]} maxBarSize={70} cursor="pointer"
                onClick={(d) => setProjectFilter(d.project)}>
                {summary.byProject.map((p) => <Cell key={p.project} fill={colorOf(p.project)} />)}
              </Bar>
              <Customized component={(props) => <DeltaBadges {...props} series={summary.byProject} />} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="panel">
          <div className="panel-head"><h3>Cost by Team</h3></div>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={summary.byTeam} dataKey="cost" nameKey="team" cx="50%" cy="50%"
                innerRadius={66} outerRadius={104} paddingAngle={2}
                label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                labelLine={false} style={{ fontSize: 12, fontWeight: 700 }}>
                {summary.byTeam.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => inr(v)} contentStyle={{ borderRadius: 12, border: "1px solid #ebe9f3", fontSize: 13 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="legend">
            {summary.byTeam.map((t, i) => (
              <div className="li" key={t.team}>
                <span className="sw" style={{ background: PALETTE[i % PALETTE.length] }} />
                {t.team} · <b style={{ color: "var(--ink)" }}>{inr(t.cost)}</b>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* stacked area: daily spend by project */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><h3>Daily Spend by Project</h3><span className="sub">stacked cost per day</span></div>
        <ResponsiveContainer width="100%" height={230}>
          <AreaChart data={timeline} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1eff7" />
            <XAxis dataKey="date" tick={{ fill: "#9a9db5", fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={inrShort} tick={{ fill: "#9a9db5", fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v, n) => [inr(v), n]} contentStyle={{ borderRadius: 12, border: "1px solid #ebe9f3", fontSize: 13 }} />
            {projNames.map((p) => (
              <Area key={p} type="monotone" dataKey={p} stackId="1"
                stroke={colorOf(p)} fill={colorOf(p)} fillOpacity={0.55} strokeWidth={1.5} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
        <div className="legend">
          {projNames.map((p) => (
            <div className="li" key={p}><span className="sw" style={{ background: colorOf(p) }} />{p}</div>
          ))}
        </div>
      </div>

      {/* anomalies */}
      {anomalies.length > 0 && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-head"><h3>⚠️ Anomaly Detection</h3><span className="sub">{anomalies.length} flagged</span></div>
          {anomalies.map((a, i) => (
            <div className="anom" key={i}>
              <span className={`sev ${a.severity}`} />
              <div>
                <div className="at">{a.title || a.type.replace(/_/g, " ")}<span className={`sev-pill ${a.severity}`}>{a.severity}</span></div>
                <div className="ar">{a.reason}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* meeting table */}
      <div className="panel">
        <div className="panel-head">
          <h3>Meeting Breakdown {projectFilter && `· ${projectFilter}`}</h3>
          <span className="sub">{shown.length} meetings · click a row for detail</span>
        </div>
        <table>
          <thead><tr>
            <th>Meeting</th><th>Project</th><th>Confidence</th>
            <th className="txt-right">People</th><th className="txt-right">Hours</th><th className="txt-right">Cost</th>
          </tr></thead>
          <tbody>
            {shown.map((m) => (
              <tr key={m.id} onClick={() => setSelected(m)}>
                <td style={{ fontWeight: 600 }}>{m.title}</td>
                <td><span className="tag">{m.project}</span></td>
                <td><span className={`conf ${m.confidence >= 0.6 ? "ok" : "low"}`}>{(m.confidence * 100).toFixed(0)}%</span>{" "}
                  <span className="dot-method">{m.method}{m.needsReview ? " ⚑" : ""}</span></td>
                <td className="txt-right">{m.attendees.length}</td>
                <td className="txt-right">{m.durationHours}h</td>
                <td className="txt-right money">{inr(m.meetingCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && <Drawer m={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function Kpi({ label, value, sub, accent }) {
  return (
    <div className="kpi">
      <div className="k-label">{label}</div>
      <div className="k-value">{value}</div>
      <div className="k-sub">{sub}</div>
      <div className="k-accent" style={{ background: accent }} />
    </div>
  );
}

function Drawer({ m, onClose }) {
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="drawer">
        <button className="drawer-x" onClick={onClose}>✕</button>
        <h2 style={{ fontSize: 18, marginTop: 4 }}>{m.title}</h2>
        <div className="kv"><span className="k">Project</span><span className="v">{m.project}</span></div>
        <div className="kv"><span className="k">Attribution</span><span className="v">{m.method}</span></div>
        <div className="kv"><span className="k">Confidence</span><span className="v">{(m.confidence * 100).toFixed(0)}%{m.needsReview ? " (review)" : ""}</span></div>
        <div className="kv"><span className="k">Duration</span><span className="v">{m.durationHours} h</span></div>
        <div className="kv"><span className="k">Total cost</span><span className="v">{inr(m.meetingCost)}</span></div>
        <h3 style={{ fontSize: 14, marginTop: 22, marginBottom: 4 }}>Attendee cost split</h3>
        {m.attendeeCosts.map((a, i) => (
          <div className="kv" key={i}>
            <span className="k">{a.name} <span style={{ color: "var(--ink-3)" }}>· {a.role}</span></span>
            <span className="v">{inr(a.cost)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
