import { useEffect, useState } from "react";
import { api } from "../api";

type DeckStat = {
  id: string;
  title: string;
  status: string;
  cardCount: number;
  targetCardCount: number | null;
  completionPct: number | null;
  deadline: string | null;
  isOverdue: boolean;
  daysUntilDeadline: number | null;
};

type Summary = {
  totalDecks: number;
  totalCards: number;
  avgCompletion: number;
  overdueDecks: number;
  pendingReview: number;
  approvedPct: number;
};

export function ContentStatsPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [decks, setDecks] = useState<DeckStat[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.contentStats()
      .then((data: any) => { setSummary(data.summary); setDecks(data.decks); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">Loading stats...</div>;

  const overdue = decks.filter((d) => d.isOverdue);

  return (
    <div>
      <div className="page-header">
        <h1>Content Pipeline Stats</h1>
        <p>Completion tracking, deadline monitoring, and production overview</p>
      </div>

      {/* Summary cards */}
      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginBottom: 24 }}>
          <StatCard label="Total Decks" value={summary.totalDecks} />
          <StatCard label="Total Cards" value={summary.totalCards} />
          <StatCard label="Avg Completion" value={`${summary.avgCompletion}%`} />
          <StatCard label="Approved %" value={`${summary.approvedPct}%`} color="var(--green)" />
          <StatCard label="Pending Review" value={summary.pendingReview} color="var(--accent)" />
          <StatCard label="Overdue Decks" value={summary.overdueDecks} color={summary.overdueDecks > 0 ? "var(--red)" : undefined} />
        </div>
      )}

      {/* Overdue alerts */}
      {overdue.length > 0 && (
        <div className="card" style={{ marginBottom: 20, borderLeft: "3px solid var(--red)", padding: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "var(--red)", marginBottom: 10 }}>
            ⚠ Overdue Decks ({overdue.length})
          </div>
          {overdue.map((d) => (
            <div key={d.id} style={{ fontSize: 13, marginBottom: 6, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 600 }}>{d.title}</span>
              <span style={{ color: "var(--red)", fontSize: 12 }}>
                {Math.abs(d.daysUntilDeadline ?? 0)} day{Math.abs(d.daysUntilDeadline ?? 0) !== 1 ? "s" : ""} overdue
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Deck progress table */}
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Deck</th>
                <th>Status</th>
                <th>Cards</th>
                <th>Target</th>
                <th>Completion</th>
                <th>Deadline</th>
                <th>Days Left</th>
              </tr>
            </thead>
            <tbody>
              {decks.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontWeight: 600, fontSize: 13 }}>{d.title}</td>
                  <td>
                    <span className={`badge ${statusColor(d.status)}`} style={{ fontSize: 11 }}>{d.status}</span>
                  </td>
                  <td style={{ fontSize: 13 }}>{d.cardCount}</td>
                  <td style={{ fontSize: 13, color: "var(--text-secondary)" }}>{d.targetCardCount ?? "—"}</td>
                  <td>
                    {d.completionPct !== null ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ flex: 1, height: 6, background: "var(--border)", borderRadius: 3, overflow: "hidden" }}>
                          <div style={{
                            width: `${Math.min(d.completionPct, 100)}%`,
                            height: "100%",
                            background: d.completionPct >= 100 ? "var(--green)" : "var(--accent)",
                            borderRadius: 3,
                          }} />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600, minWidth: 35 }}>{d.completionPct}%</span>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>—</span>
                    )}
                  </td>
                  <td>
                    <span style={{ fontSize: 12, color: d.isOverdue ? "var(--red)" : "var(--text-secondary)" }}>
                      {d.deadline ? new Date(d.deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"}
                    </span>
                  </td>
                  <td>
                    {d.daysUntilDeadline !== null ? (
                      <span style={{
                        fontSize: 12, fontWeight: 600,
                        color: d.daysUntilDeadline < 0 ? "var(--red)" : d.daysUntilDeadline <= 3 ? "var(--yellow)" : "var(--green)",
                      }}>
                        {d.daysUntilDeadline < 0 ? `${Math.abs(d.daysUntilDeadline)}d overdue` : `${d.daysUntilDeadline}d`}
                      </span>
                    ) : "—"}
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

function StatCard({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="card" style={{ padding: "16px 18px", textAlign: "center" }}>
      <div style={{ fontSize: 24, fontWeight: 700, color: color ?? "var(--text)" }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>{label}</div>
    </div>
  );
}

function statusColor(status: string) {
  const map: Record<string, string> = {
    DRAFT: "badge-yellow", SUBMITTED: "badge-blue", UNDER_REVIEW: "badge-purple",
    REJECTED: "badge-red", APPROVED: "badge-green", PUBLISHED: "badge-green",
  };
  return map[status] ?? "badge-yellow";
}
