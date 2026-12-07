import { ArrowLeft, Eye, EyeOff, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
  approvedCardsCount?: number;
  fixedPay?: number;
  perCardRate?: number;
  calculatedPay?: number;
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
  const navigate = useNavigate();
  const [creators, setCreators] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [sortBy, setSortBy] = useState<"cards" | "decks" | "approval">("cards");
  const [revealedPayIds, setRevealedPayIds] = useState<Record<string, boolean>>({});
  const [editingPayCreator, setEditingPayCreator] = useState<Creator | null>(null);
  const [payForm, setPayForm] = useState({ fixedPay: "0", perCardRate: "0" });
  const [savingPay, setSavingPay] = useState(false);
  const [payError, setPayError] = useState("");

  async function loadCreators() {
    setLoading(true);
    try {
      setCreators(await api.creators());
    } catch {
      setCreators([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCreators();
  }, []);

  async function saveCreatorPay(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPayCreator) return;
    setSavingPay(true);
    setPayError("");
    try {
      const fixedPay = Math.max(0, Number(payForm.fixedPay) || 0);
      const perCardRate = Math.max(0, Number(payForm.perCardRate) || 0);
      await api.updateTeamMemberCompensation(editingPayCreator.id, { fixedPay, perCardRate });
      setEditingPayCreator(null);
      await loadCreators();
    } catch (err: any) {
      setPayError(err.message);
    } finally {
      setSavingPay(false);
    }
  }

  if (loading) return <div className="loading">Loading creators...</div>;

  const totalDecks = creators.reduce((s, c) => s + c.deckCount, 0);
  const totalCards = creators.reduce((s, c) => s + c.totalCards, 0);
  const totalApproved = creators.reduce((s, c) => s + c.approvedDecks, 0);
  const avgApproval = creators.length > 0
    ? Math.round(creators.reduce((s, c) => s + c.approvalRate, 0) / creators.length)
    : 0;

  const filteredCreators = creators
    .filter((c) => {
      const q = search.trim().toLowerCase();
      const matchesSearch = !q || (c.displayName ?? "").toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
      const matchesRole = !roleFilter || c.role === roleFilter;
      return matchesSearch && matchesRole;
    })
    .sort((a, b) => {
      if (sortBy === "decks") return b.deckCount - a.deckCount;
      if (sortBy === "approval") return b.approvalRate - a.approvalRate;
      return b.totalCards - a.totalCards;
    });

  return (
    <div>
      <div className="page-header" style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <button
          type="button"
          onClick={() => navigate("/")}
          aria-label="Back to Overview"
          title="Back to Overview"
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "var(--bg-card)",
            color: "var(--text)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        <h1 style={{ margin: 0 }}>Creator Productivity</h1>
      </div>

      {/* Summary stats — single compact row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
          gap: 12,
          marginBottom: 12,
        }}
      >
        <div className="stat-card" style={{ padding: "14px 16px" }}>
          <div className="stat-label" style={{ fontSize: 11 }}>Creators</div>
          <div className="stat-value" style={{ fontSize: 24, marginTop: 6 }}>{creators.length}</div>
        </div>
        <div className="stat-card" style={{ padding: "14px 16px" }}>
          <div className="stat-label" style={{ fontSize: 11 }}>Decks Created</div>
          <div className="stat-value" style={{ fontSize: 24, marginTop: 6 }}>{totalDecks}</div>
        </div>
        <div className="stat-card" style={{ padding: "14px 16px" }}>
          <div className="stat-label" style={{ fontSize: 11 }}>Cards Created</div>
          <div className="stat-value" style={{ fontSize: 24, marginTop: 6 }}>{totalCards}</div>
        </div>
        <div className="stat-card" style={{ padding: "14px 16px" }}>
          <div className="stat-label" style={{ fontSize: 11 }}>Approved Decks</div>
          <div className="stat-value" style={{ fontSize: 24, marginTop: 6, color: "var(--green)" }}>{totalApproved}</div>
        </div>
        <div className="stat-card" style={{ padding: "14px 16px" }}>
          <div className="stat-label" style={{ fontSize: 11 }}>Avg Approval</div>
          <div className="stat-value" style={{ fontSize: 24, marginTop: 6, color: approvalColor(avgApproval) }}>{avgApproval}%</div>
        </div>
      </div>

      <div className="filter-bar" style={{ marginBottom: 12, padding: "10px 14px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search creator..."
          style={{ minWidth: 220, flex: "1 1 220px", height: 36, minHeight: 36 }}
        />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role" style={{ minWidth: 145, height: 36, minHeight: 36 }}>
          <option value="">All Roles</option>
          <option value="CREATOR">Creator</option>
          <option value="CONTENT_LEAD">Content Lead</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} aria-label="Sort creators" style={{ minWidth: 165, height: 36, minHeight: 36 }}>
          <option value="cards">Sort: Most Cards</option>
          <option value="decks">Sort: Most Decks</option>
          <option value="approval">Sort: Approval Rate</option>
        </select>
      </div>

      {creators.length === 0 ? (
        <div className="empty-state">
          <h3>No creators yet</h3>
          <p>Assign the CREATOR role to users from Team &amp; Permissions</p>
        </div>
      ) : (
        <div className="card creators-table-card" style={{ padding: 0, overflow: "hidden" }}>
          <style>{`
            .creators-table-card table th { padding: 9px 14px; font-size: 11px; }
            .creators-table-card table td { padding: 11px 14px; }
          `}</style>
          <table style={{ width: "100%", tableLayout: "auto" }}>
            <thead>
              <tr>
                <th>Creator</th>
                <th style={{ textAlign: "center" }}>Decks</th>
                <th style={{ textAlign: "center" }}>Cards</th>
                <th style={{ textAlign: "center" }}>Approved / Rejected</th>
                <th>Approval Rate</th>
                <th>Payout</th>
              </tr>
            </thead>
            <tbody>
              {filteredCreators.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 24, color: "var(--text-secondary)" }}>
                    No creators match the current filters.
                  </td>
                </tr>
              ) : filteredCreators.map((creator) => {
                const fixedPay = Number(creator.fixedPay ?? 0);
                const perCardRate = Number(creator.perCardRate ?? 0);
                const approvedCardsCount = Number(creator.approvedCardsCount ?? 0);
                const calculatedPay = Number(creator.calculatedPay ?? 0);
                const isPayRevealed = Boolean(revealedPayIds[creator.id]);
                return (
                <tr key={creator.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {creator.displayName || creator.email}
                      </span>
                      <span className={`badge ${creator.role === "CONTENT_LEAD" ? "badge-purple" : "badge-blue"}`}>
                        {creator.role.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                      {creator.displayName ? `${creator.email} · ` : ""}Joined {formatDate(creator.joinedAt)}
                    </div>
                  </td>
                  <td style={{ textAlign: "center", fontWeight: 700, fontSize: 14 }}>{creator.deckCount}</td>
                  <td style={{ textAlign: "center", fontWeight: 700, fontSize: 14 }}>{creator.totalCards}</td>
                  <td style={{ textAlign: "center", fontWeight: 700, fontSize: 13 }}>
                    <span style={{ color: "var(--green)" }}>{creator.approvedDecks}</span>
                    <span style={{ color: "var(--text-tertiary)", margin: "0 4px" }}>/</span>
                    <span style={{ color: creator.rejectedDecks > 0 ? "var(--red)" : "var(--text-secondary)" }}>
                      {creator.rejectedDecks}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ flex: 1, minWidth: 80, maxWidth: 140 }}>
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
                      <span style={{ fontWeight: 700, color: approvalColor(creator.approvalRate), fontSize: 13, minWidth: 38, textAlign: "right" }}>
                        {creator.approvalRate}%
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 13, letterSpacing: isPayRevealed ? "normal" : "0.08em" }}>
                        {isPayRevealed ? `₹${calculatedPay.toLocaleString()}` : "••••••"}
                      </span>
                      <button
                        type="button"
                        className="btn-secondary"
                        aria-label={isPayRevealed ? `Hide payout for ${creator.displayName || creator.email}` : `Show payout for ${creator.displayName || creator.email}`}
                        title={isPayRevealed ? "Hide payout" : "Show payout"}
                        style={{ padding: "4px 6px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        onClick={() => setRevealedPayIds((prev) => ({ ...prev, [creator.id]: !prev[creator.id] }))}
                      >
                        {isPayRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        aria-label={`Edit payout for ${creator.displayName || creator.email}`}
                        title="Edit payout rates"
                        style={{ padding: "4px 6px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        onClick={() => {
                          setPayError("");
                          setEditingPayCreator(creator);
                          setPayForm({
                            fixedPay: String(fixedPay),
                            perCardRate: String(perCardRate),
                          });
                        }}
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                    </div>
                    {isPayRevealed && (
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 3 }}>
                        ₹{fixedPay.toLocaleString()} + ₹{perCardRate} × {approvedCardsCount} approved
                      </div>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editingPayCreator && (
        <div style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 460, maxWidth: "100%", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>Edit Payout · {editingPayCreator.displayName || editingPayCreator.email}</h2>
              <button onClick={() => setEditingPayCreator(null)} style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-secondary)" }}>Close</button>
            </div>
            {payError && <div style={{ background: "rgba(239,68,68,.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "8px 12px", marginBottom: 12, color: "var(--red)", fontSize: 13 }}>{payError}</div>}
            <form onSubmit={saveCreatorPay}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="form-group">
                  <label>Fixed Pay (₹)</label>
                  <input type="number" min="0" step="any" value={payForm.fixedPay} onChange={(e) => setPayForm({ ...payForm, fixedPay: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Per Approved Card Rate (₹)</label>
                  <input type="number" min="0" step="any" value={payForm.perCardRate} onChange={(e) => setPayForm({ ...payForm, perCardRate: e.target.value })} />
                </div>
              </div>
              <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--bg-card-hover)", border: "1px solid var(--border)", fontSize: 12.5, marginBottom: 14 }}>
                {(() => {
                  const fixed = Math.max(0, Number(payForm.fixedPay) || 0);
                  const rate = Math.max(0, Number(payForm.perCardRate) || 0);
                  const cards = Number(editingPayCreator.approvedCardsCount ?? 0);
                  const total = Math.round((fixed + rate * cards) * 100) / 100;
                  return (
                    <span>
                      Calculated Pay: <b>₹{total.toLocaleString()}</b>{" "}
                      <span style={{ color: "var(--text-secondary)" }}>
                        (₹{fixed.toLocaleString()} fixed + ₹{rate} × {cards} approved {cards === 1 ? "card" : "cards"})
                      </span>
                    </span>
                  );
                })()}
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button type="button" className="btn-secondary" onClick={() => setEditingPayCreator(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={savingPay}>
                  {savingPay ? "Saving..." : "Save Payout"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
