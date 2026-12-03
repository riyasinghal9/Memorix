import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

export function RetentionPage() {
  const [deckId, setDeckId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.retentionRates(Object.keys(params).length ? params : undefined), [deckId, dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading retention data…</div>;
  if (!data || data.length === 0)
    return <div className="empty-state"><h3>No retention data</h3><p>Retention Rate = (Good + Easy) ÷ Total responses</p></div>;

  const chartData = data.map((d: any) => ({
    name: d.deckTitle.length > 30 ? d.deckTitle.slice(0, 30) + "…" : d.deckTitle,
    retention: d.retentionRate,
  }));

  return (
    <div>
      <div className="page-header">
        <h1>Retention Rate per Topic</h1>
        <p>Percentage of reviews where students successfully recalled (Good + Easy)</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom={dateFrom} dateTo={dateTo} onDeckChange={setDeckId} onDateFromChange={setDateFrom} onDateToChange={setDateTo} />

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <div className="card-title">Retention by Deck</div>
        </div>
        <ResponsiveContainer width="100%" height={Math.max(250, data.length * 40)}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 180 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2e3a" />
            <XAxis type="number" tick={{ fill: "#9ca3af", fontSize: 11 }} domain={[0, 100]} />
            <YAxis type="category" dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} width={170} />
            <Tooltip contentStyle={{ background: "#1a1d27", border: "1px solid #2a2e3a", borderRadius: 8 }} />
            <Bar dataKey="retention" fill="#22c55e" radius={[0, 4, 4, 0]} name="Retention %" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Detailed Breakdown</div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Deck</th>
                <th>Retention Rate</th>
                <th>% Again</th>
                <th>% Hard</th>
                <th>% Good</th>
                <th>% Easy</th>
                <th>Total Reviews</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d: any) => (
                <tr key={d.deckId}>
                  <td style={{ fontWeight: 500 }}>{d.deckTitle}</td>
                  <td>
                    <span style={{ fontWeight: 600, color: d.retentionRate >= 70 ? "var(--green)" : d.retentionRate >= 40 ? "var(--yellow)" : "var(--red)" }}>
                      {d.retentionRate}%
                    </span>
                  </td>
                  <td style={{ color: "var(--red)" }}>{d.pctAgain}%</td>
                  <td style={{ color: "var(--orange)" }}>{d.pctHard}%</td>
                  <td style={{ color: "var(--green)" }}>{d.pctGood}%</td>
                  <td style={{ color: "var(--blue)" }}>{d.pctEasy}%</td>
                  <td>{d.totalReviews}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
