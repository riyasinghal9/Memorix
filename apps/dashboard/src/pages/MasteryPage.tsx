import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";

export function MasteryPage() {
  const [deckId, setDeckId] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  const { data, loading } = useFetch(() => api.attemptsToMastery(Object.keys(params).length ? params : undefined), [deckId]);

  if (loading) return <div className="loading">Loading mastery data…</div>;
  if (!data || data.length === 0)
    return <div className="empty-state"><h3>No mastery data</h3><p>Cards need to be reviewed to track mastery progress</p></div>;

  const mastered = data.filter((d: any) => d.mastered).length;
  const notMastered = data.filter((d: any) => !d.mastered).length;
  const avgReviews = data.length > 0 ? Math.round(data.reduce((s: number, d: any) => s + d.totalReviews, 0) / data.length) : 0;

  return (
    <div>
      <div className="page-header">
        <h1>Attempts to Mastery</h1>
        <p>How many reviews students need before mastering each concept</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom="" dateTo="" onDeckChange={setDeckId} onDateFromChange={() => {}} onDateToChange={() => {}} showDeckFilter={true} />

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Mastered Cards</div>
          <div className="stat-value" style={{ color: "var(--green)" }}>{mastered}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Not Yet Mastered</div>
          <div className="stat-value" style={{ color: "var(--yellow)" }}>{notMastered}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Reviews/Card</div>
          <div className="stat-value">{avgReviews}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Mastery Rate</div>
          <div className="stat-value" style={{ color: "var(--accent)" }}>
            {data.length > 0 ? Math.round((mastered / data.length) * 100) : 0}%
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Card Mastery Details</div>
          <div className="card-subtitle">Sorted by total reviews needed (hardest concepts first)</div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Concept</th>
                <th>Type</th>
                <th>Deck</th>
                <th>Total Reviews</th>
                <th>Consecutive Correct</th>
                <th>Mastered</th>
                <th>Difficulty</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d: any) => (
                <tr key={d.cardId}>
                  <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.front}</td>
                  <td><span className={`badge ${d.cardType === "cloze" ? "badge-purple" : "badge-blue"}`} style={{ fontSize: 10 }}>{d.cardType}</span></td>
                  <td>{d.deckTitle}</td>
                  <td style={{ fontWeight: 600 }}>{d.totalReviews}</td>
                  <td>{d.consecutiveCorrect}</td>
                  <td>{d.mastered ? <span className="badge badge-green">Yes</span> : <span className="badge badge-yellow">No</span>}</td>
                  <td>
                    <span className={`badge ${d.difficulty === "easy" ? "badge-green" : d.difficulty === "moderate" ? "badge-yellow" : d.difficulty === "hard" ? "badge-red" : "badge-blue"}`}>
                      {d.difficulty.replace("_", " ")}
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
