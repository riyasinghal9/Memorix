import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

const SEGMENT_COLORS = { strong: "#22c55e", moderate: "#eab308", weak: "#ef4444" };

export function CohortPage() {
  const [deckId, setDeckId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.cohort(Object.keys(params).length ? params : undefined), [deckId, dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading cohort data…</div>;
  if (!data || !data.students || data.students.length === 0)
    return <div className="empty-state"><h3>No student data</h3><p>Students need to review cards to appear in cohort analysis</p></div>;

  const segmentData = [
    { name: "Strong", value: data.segments.strong, color: SEGMENT_COLORS.strong },
    { name: "Moderate", value: data.segments.moderate, color: SEGMENT_COLORS.moderate },
    { name: "Weak", value: data.segments.weak, color: SEGMENT_COLORS.weak },
  ];

  return (
    <div>
      <div className="page-header">
        <h1>Student Cohorts</h1>
        <p>Compare student performance segments — strong ≥70% retention, moderate ≥40%, weak &lt;40%</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom={dateFrom} dateTo={dateTo} onDeckChange={setDeckId} onDateFromChange={setDateFrom} onDateToChange={setDateTo} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Students</div>
          <div className="stat-value">{data.totalStudents}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Strong Students</div>
          <div className="stat-value" style={{ color: "var(--green)" }}>{data.segments.strong}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Moderate Students</div>
          <div className="stat-value" style={{ color: "var(--yellow)" }}>{data.segments.moderate}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Weak Students</div>
          <div className="stat-value" style={{ color: "var(--red)" }}>{data.segments.weak}</div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title">Segment Distribution</div>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={segmentData.filter(d => d.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} innerRadius={50} label>
                {segmentData.map((d, i) => (
                  <Cell key={i} fill={d.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 8 }}>
            {segmentData.map((d) => (
              <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: d.color }} />
                {d.name}: {d.value}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Segment Breakdown</div>
          </div>
          <div style={{ fontSize: 14, lineHeight: 2 }}>
            <p><strong>Strong (≥70% retention):</strong> {data.segments.strong} students — These students have solid recall and need minimal intervention</p>
            <p><strong>Moderate (40-70%):</strong> {data.segments.moderate} students — These students benefit from increased review frequency</p>
            <p><strong>Weak (&lt;40%):</strong> {data.segments.weak} students — These students need targeted reinforcement on weak concepts</p>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">All Students</div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Total Reviews</th>
                <th>Retention Rate</th>
                <th>Weakness Score</th>
                <th>Avg Latency</th>
                <th>Segment</th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((s: any) => (
                <tr key={s.userId}>
                  <td style={{ fontWeight: 500 }}>{s.displayName}</td>
                  <td>{s.totalReviews}</td>
                  <td style={{ color: s.retentionRate >= 70 ? "var(--green)" : s.retentionRate >= 40 ? "var(--yellow)" : "var(--red)" }}>
                    {s.retentionRate}%
                  </td>
                  <td>{s.weaknessScore}</td>
                  <td>{s.avgLatencyMs ? `${(s.avgLatencyMs / 1000).toFixed(1)}s` : "—"}</td>
                  <td>
                    <span className={`badge ${s.segment === "strong" ? "badge-green" : s.segment === "moderate" ? "badge-yellow" : "badge-red"}`}>
                      {s.segment}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
