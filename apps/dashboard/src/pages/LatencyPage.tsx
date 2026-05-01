import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

export function LatencyPage() {
  const [deckId, setDeckId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.recallLatency(Object.keys(params).length ? params : undefined), [deckId, dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading latency data…</div>;
  if (!data || data.length === 0)
    return <div className="empty-state"><h3>No latency data</h3><p>Latency is recorded automatically when students review cards in the app</p></div>;

  const chartData = data.slice(0, 20).map((d: any) => ({
    name: d.front.length > 45 ? d.front.slice(0, 45) + "…" : d.front,
    latency: d.avgLatencyMs,
  }));

  const strengthCounts = {
    strong: data.filter((d: any) => d.memoryStrength === "strong").length,
    moderate: data.filter((d: any) => d.memoryStrength === "moderate").length,
    weak: data.filter((d: any) => d.memoryStrength === "weak").length,
    veryWeak: data.filter((d: any) => d.memoryStrength === "very_weak").length,
  };

  return (
    <div>
      <div className="page-header">
        <h1>Recall Latency</h1>
        <p>Average response time per concept — slower = weaker memory, even if answered correctly</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom={dateFrom} dateTo={dateTo} onDeckChange={setDeckId} onDateFromChange={setDateFrom} onDateToChange={setDateTo} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Strong (&lt;1.5s)</div>
          <div className="stat-value" style={{ color: "var(--green)" }}>{strengthCounts.strong}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Moderate (1.5-3s)</div>
          <div className="stat-value" style={{ color: "var(--yellow)" }}>{strengthCounts.moderate}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Weak (3-5s)</div>
          <div className="stat-value" style={{ color: "var(--orange)" }}>{strengthCounts.weak}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Very Weak (&gt;5s)</div>
          <div className="stat-value" style={{ color: "var(--red)" }}>{strengthCounts.veryWeak}</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <div className="card-title">Slowest Recall Concepts</div>
        </div>
        <ResponsiveContainer width="100%" height={500}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2e3a" />
            <XAxis type="number" tick={{ fill: "#9ca3af", fontSize: 11 }} />
            <YAxis type="category" dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} width={280} />
            <Tooltip contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }} formatter={(v: any) => `${v}ms`} />
            <Bar dataKey="latency" fill="#f97316" radius={[0, 4, 4, 0]} name="Avg Latency (ms)" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">All Cards by Latency</div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Concept</th>
                <th>Type</th>
                <th>Deck</th>
                <th>Avg Latency</th>
                <th>Reviews</th>
                <th>Memory Strength</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d: any) => (
                <tr key={d.cardId}>
                  <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.front}</td>
                  <td><span className={`badge ${d.cardType === "cloze" ? "badge-purple" : "badge-blue"}`} style={{ fontSize: 10 }}>{d.cardType}</span></td>
                  <td>{d.deckTitle}</td>
                  <td style={{ fontWeight: 600 }}>{(d.avgLatencyMs / 1000).toFixed(1)}s</td>
                  <td>{d.reviewCount}</td>
                  <td>
                    <span className={`badge ${d.memoryStrength === "strong" ? "badge-green" : d.memoryStrength === "moderate" ? "badge-yellow" : d.memoryStrength === "weak" ? "badge-orange" : "badge-red"}`}>
                      {d.memoryStrength.replace("_", " ")}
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
