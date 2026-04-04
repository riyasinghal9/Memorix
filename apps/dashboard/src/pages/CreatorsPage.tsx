import { useEffect, useState } from "react";
import { api } from "../api";

type Creator = {
  id: string;
  email: string;
  displayName?: string;
  role: string;
  joinedAt: string;
  deckCount: number;
  approvedDecks: number;
  rejectedDecks: number;
  totalCards: number;
  approvalRate: number;
};

function approvalColor(rate: number) {
  if (rate >= 80) return "var(--green)";
  if (rate >= 50) return "var(--yellow)";
  return "var(--red)";
}

function formatDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function CreatorsPage() {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.creators()
      .then(setCreators)
      .catch(() => setCreators([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading">Loading creators...</div>;

  const totalDecks = creators.reduce((s, c) => s + c.deckCount, 0);
  const totalCards = creators.reduce((s, c) => s + c.totalCards, 0);
  const totalApproved = creators.reduce((s, c) => s + c.approvedDecks, 0);
  const avgApproval = creators.length > 0
    ? Math.round(creators.reduce((s, c) => s + c.approvalRate, 0) / creators.length)
    : 0;

  return (
    <div>
      <div className="page-header">
        <h1>Creator Productivity</h1>
        <p>Output and approval metrics per content creator</p>
      </div>

      {/* Summary stats */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-label">Total Creators</div>
          <div className="stat-value">{creators.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Decks Created</div>
          <div className="stat-value">{totalDecks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Cards Created</div>
          <div className="stat-value">{totalCards}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Approval Rate</div>
          <div className="stat-value" style={{ color: approvalColor(avgApproval) }}>{avgApproval}%</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Approved Decks</div>
          <div className="stat-value" style={{ color: "var(--green)" }}>{totalApproved}</div>
        </div>
      </div>

      {creators.length === 0 ? (
        <div className="empty-state">
          <h3>No creators yet</h3>
          <p>Assign the CREATOR role to users from the Admin panel</p>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Creator</th>
                  <th>Role</th>
                  <th>Joined</th>
                  <th>Decks</th>
                  <th>Cards</th>
                  <th>Approved</th>
                  <th>Rejected</th>
                  <th>Approval Rate</th>
                </tr>
              </thead>
              <tbody>
                {creators
                  .sort((a, b) => b.totalCards - a.totalCards)
                  .map((creator) => (
                    <tr key={creator.id}>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          {creator.displayName || creator.email}
                        </div>
                        {creator.displayName && (
                          <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{creator.email}</div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${creator.role === "CONTENT_LEAD" ? "badge-purple" : "badge-blue"}`}>
                          {creator.role}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: "var(--text-secondary)" }}>{formatDate(creator.joinedAt)}</td>
                      <td style={{ fontWeight: 600 }}>{creator.deckCount}</td>
                      <td style={{ fontWeight: 600 }}>{creator.totalCards}</td>
                      <td style={{ color: "var(--green)", fontWeight: 600 }}>{creator.approvedDecks}</td>
                      <td style={{ color: creator.rejectedDecks > 0 ? "var(--red)" : "var(--text-secondary)", fontWeight: 600 }}>
                        {creator.rejectedDecks}
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ flex: 1, minWidth: 80, maxWidth: 120 }}>
                            <div className="progress-bar">
                              <div
                                className="progress-bar-fill"
                                style={{
                                  width: `${creator.approvalRate}%`,
                                  background: approvalColor(creator.approvalRate),
                                }}
                              />
                            </div>
                          </div>
                          <span style={{ fontWeight: 700, color: approvalColor(creator.approvalRate), fontSize: 13, minWidth: 36 }}>
                            {creator.approvalRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
