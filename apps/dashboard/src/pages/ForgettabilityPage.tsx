import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

export function ForgettabilityPage() {
  const [deckId, setDeckId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.forgettability(Object.keys(params).length ? params : undefined), [deckId, dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading forgettability data…</div>;
  if (!data || data.length === 0)
    return <div className="empty-state"><h3>No forgettability data</h3><p>Forget events are detected when a student previously answered "Good" or "Easy" and later answers "Again"</p></div>;

  const chartData = data.slice(0, 20).map((d: any) => ({
    name: d.front.length > 45 ? d.front.slice(0, 45) + "…" : d.front,
    index: d.forgettabilityIndex,
  }));

  const severityCounts = {
    critical: data.filter((d: any) => d.severity === "critical").length,
    high: data.filter((d: any) => d.severity === "high").length,
    moderate: data.filter((d: any) => d.severity === "moderate").length,
    low: data.filter((d: any) => d.severity === "low").length,
  };

  return (
    <div>
      <div className="page-header">
        <h1>Forgettability Index</h1>
        <p>Measures memory stability — how often students forget concepts they previously knew</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom={dateFrom} dateTo={dateTo} onDeckChange={setDeckId} onDateFromChange={setDateFrom} onDateToChange={setDateTo} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Critical</div>
          <div className="stat-value" style={{ color: "var(--red)" }}>{severityCounts.critical}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">High</div>
          <div className="stat-value" style={{ color: "var(--orange)" }}>{severityCounts.high}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Moderate</div>
          <div className="stat-value" style={{ color: "var(--yellow)" }}>{severityCounts.moderate}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Low</div>
          <div className="stat-value" style={{ color: "var(--green)" }}>{severityCounts.low}</div>
        </div>
      </div>

      {/* Chart */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <div className="card-title">Top Forgettable Concepts</div>
        </div>
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2e3a" />
            <XAxis type="number" tick={{ fill: "#9ca3af", fontSize: 11 }} domain={[0, 100]} />
            <YAxis type="category" dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} width={280} />
            <Tooltip contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }} />
            <Bar dataKey="index" fill="#ef4444" radius={[0, 4, 4, 0]} name="Forgettability %" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">All Concepts by Forgettability</div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Concept</th>
                <th>Type</th>
                <th>Deck</th>
                <th>Forgettability</th>
                <th>Forget Events</th>
                <th>Total Good/Easy</th>
                <th>Severity</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d: any) => (
                <tr key={d.cardId}>
                  <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.front}</td>
                  <td><span className={`badge ${d.cardType === "cloze" ? "badge-purple" : "badge-blue"}`} style={{ fontSize: 10 }}>{d.cardType}</span></td>
                  <td>{d.deckTitle}</td>
                  <td style={{ fontWeight: 600 }}>{d.forgettabilityIndex}%</td>
                  <td>{d.forgetEvents}</td>
                  <td>{d.totalGoodEasy}</td>
                  <td>
                    <span className={`badge ${d.severity === "critical" ? "badge-red" : d.severity === "high" ? "badge-orange" : d.severity === "moderate" ? "badge-yellow" : "badge-green"}`}>
                      {d.severity}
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
