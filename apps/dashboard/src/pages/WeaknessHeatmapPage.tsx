import { useState } from "react";
import { api } from "../api";
import { useFetch } from "../hooks/useFetch";
import { AnalyticsFilters } from "../components/AnalyticsFilters";

export function WeaknessHeatmapPage() {
  const [deckId, setDeckId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const params: Record<string, string> = {};
  if (deckId) params.deckId = deckId;
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;
  const { data, loading } = useFetch(() => api.weaknessHeatmap(Object.keys(params).length ? params : undefined), [deckId, dateFrom, dateTo]);

  if (loading) return <div className="loading">Loading heatmap…</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Concept Weakness Heatmap</h1>
        <p>Visualize which concepts are weak across students — red = weak, yellow = moderate, green = strong</p>
      </div>

      <AnalyticsFilters deckId={deckId} dateFrom={dateFrom} dateTo={dateTo} onDeckChange={setDeckId} onDateFromChange={setDateFrom} onDateToChange={setDateTo} />

      {!data || data.length === 0 ? (
        <div className="empty-state">
          <h3>No review data yet</h3>
          <p>Students need to review cards for weakness patterns to appear</p>
        </div>
      ) : (
        data.map((deck: any) => (
          <div key={deck.deckId} className="card" style={{ marginBottom: 24 }}>
            <div className="card-header">
              <div>
                <div className="card-title">{deck.deckTitle}</div>
                <div className="card-subtitle">
                  {deck.totalReviews} reviews · Weakness: {deck.weaknessScore} · Retention: {deck.retentionRate}%
                </div>
              </div>
              <span className={`badge badge-${deck.color}`}>
                {deck.color === "red" ? "Weak" : deck.color === "yellow" ? "Moderate" : "Strong"}
              </span>
            </div>

            <div className="heatmap-grid">
              {deck.cards.map((card: any) => (
                <div key={card.cardId} className={`heatmap-cell ${card.color}`}>
                  <div className="heatmap-cell-title" title={card.front}>{card.front}</div>
                  <div className="heatmap-cell-stats">
                    <span>Weakness: {card.weaknessScore}</span>
                    <span>Retention: {card.retentionRate}%</span>
                    <span>{card.totalReviews} reviews</span>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <div className="progress-bar">
                      <div
                        className="progress-bar-fill"
                        style={{
                          width: `${card.retentionRate}%`,
                          background: card.color === "green" ? "var(--green)" : card.color === "yellow" ? "var(--yellow)" : "var(--red)",
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
