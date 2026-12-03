import { useState, useEffect } from "react";
import { api } from "../api";

type Props = {
  deckId: string;
  dateFrom: string;
  dateTo: string;
  onDeckChange: (id: string) => void;
  onDateFromChange: (d: string) => void;
  onDateToChange: (d: string) => void;
  showDeckFilter?: boolean;
};

export function AnalyticsFilters({ deckId, dateFrom, dateTo, onDeckChange, onDateFromChange, onDateToChange, showDeckFilter = true }: Props) {
  const [decks, setDecks] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    if (showDeckFilter) {
      api.dashboardDecks().then(setDecks).catch(() => {});
    }
  }, [showDeckFilter]);

  return (
    <div className="filter-bar">
      {showDeckFilter && (
        <div className="filter-group">
          <label>Deck</label>
          <select value={deckId} onChange={(e) => onDeckChange(e.target.value)}>
            <option value="">All Decks</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>{d.title}</option>
            ))}
          </select>
        </div>
      )}
      <div className="filter-group">
        <label>From</label>
        <input type="date" value={dateFrom} onChange={(e) => onDateFromChange(e.target.value)} />
      </div>
      <div className="filter-group">
        <label>To</label>
        <input type="date" value={dateTo} onChange={(e) => onDateToChange(e.target.value)} />
      </div>
      {(deckId || dateFrom || dateTo) && (
        <button
          className="filter-clear"
          onClick={() => { onDeckChange(""); onDateFromChange(""); onDateToChange(""); }}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
