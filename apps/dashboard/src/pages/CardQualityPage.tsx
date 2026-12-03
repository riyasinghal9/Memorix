import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";

export function CardQualityPage() {
  const [deckId, setDeckId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.cardQuality(Object.keys(params).length ? params : undefined), [deckId, dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading card quality data…</div>;
  if (!data || data.length === 0)
    return <div className="empty-state"><h3>No card quality data</h3><p>Cards need review data to compute quality scores</p></div>;

  const flaggedCount = data.filter((d: any) => d.flagged).length;

  return (
    <div>
      <div className="page-header">
        <h1>Card Quality Scores</h1>
        <p>Detect problematic or ambiguous flashcards that may confuse students</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom={dateFrom} dateTo={dateTo} onDeckChange={setDeckId} onDateFromChange={setDateFrom} onDateToChange={setDateTo} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Cards Analyzed</div>
          <div className="stat-value">{data.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Flagged Cards</div>
          <div className="stat-value" style={{ color: "var(--red)" }}>{flaggedCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Quality Score</div>
          <div className="stat-value">
            {data.length > 0 ? Math.round(data.reduce((s: number, d: any) => s + d.qualityScore, 0) / data.length) : 0}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Cards by Quality (worst first)</div>
          <div className="card-subtitle">Low quality score = consider rewriting the card</div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Concept</th>
                <th>Type</th>
                <th>Deck</th>
                <th>Quality Score</th>
                <th>Error Rate</th>
                <th>Avg Latency</th>
                <th>Variance</th>
                <th>Reviews</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d: any) => (
                <tr key={d.cardId}>
                  <td style={{ maxWidth: 250, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.front}</td>
                  <td><span className={`badge ${d.cardType === "cloze" ? "badge-purple" : "badge-blue"}`} style={{ fontSize: 10 }}>{d.cardType}</span></td>
                  <td>{d.deckTitle}</td>
                  <td style={{ fontWeight: 600, color: d.qualityScore >= 70 ? "var(--green)" : d.qualityScore >= 40 ? "var(--yellow)" : "var(--red)" }}>
                    {d.qualityScore}
                  </td>
                  <td style={{ color: d.errorRate > 50 ? "var(--red)" : "var(--text)" }}>{d.errorRate}%</td>
                  <td>{d.avgLatencyMs > 0 ? `${(d.avgLatencyMs / 1000).toFixed(1)}s` : "—"}</td>
                  <td>{d.gradeVariance}</td>
                  <td>{d.totalReviews}</td>
                  <td>
                    {d.flagged ? (
                      <span className="badge badge-red" title={d.flagReason}>
                        {d.flagReason === "high_error_rate" ? "High errors" : "Ambiguous"}
                      </span>
                    ) : (
                      <span className="badge badge-green">OK</span>
                    )}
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
