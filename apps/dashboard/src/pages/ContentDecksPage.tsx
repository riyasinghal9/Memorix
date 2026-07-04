import { useEffect, useState } from "react";
import { api } from "../api";

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "badge-yellow",
  SUBMITTED: "badge-blue",
  UNDER_REVIEW: "badge-purple",
  REJECTED: "badge-red",
  APPROVED: "badge-green",
  PUBLISHED: "badge-green",
};

const STATUS_ORDER = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "REJECTED", "APPROVED", "PUBLISHED"];

const REJECTION_TAGS = [
  "AMBIGUOUS_FRAMING",
  "MULTI_CONCEPT",
  "INCOMPLETE_ANSWER",
  "SOP_VIOLATION",
  "TAG_MISMATCH",
  "CLINICAL_INACCURACY",
];

type Deck = {
  id: string;
  title: string;
  description?: string;
  status: string;
  cardCount: number;
  targetCardCount?: number;
  deadline?: string;
  submittedAt?: string;
  rejectionReason?: string;
  creator?: { id: string; email: string; displayName?: string };
};

function formatDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function isOverdue(deadline?: string) {
  if (!deadline) return false;
  return new Date(deadline) < new Date();
}

type RejectModalProps = {
  deck: Deck;
  onClose: () => void;
  onConfirm: (reason: string) => void;
};

function RejectModal({ deck, onClose, onConfirm }: RejectModalProps) {
  const [reason, setReason] = useState("");
  return (
    <div style={overlay}>
      <div style={modal}>
        <h3 style={{ marginBottom: 12, fontSize: 16 }}>Reject: {deck.title}</h3>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 16 }}>Choose a rejection reason:</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
          {REJECTION_TAGS.map((tag) => (
            <label key={tag} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13 }}>
              <input
                type="radio"
                name="reason"
                value={tag}
                checked={reason === tag}
                onChange={() => setReason(tag)}
              />
              {tag.replace(/_/g, " ")}
            </label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={btnSecondary}>Cancel</button>
          <button
            onClick={() => reason && onConfirm(reason)}
            disabled={!reason}
            style={reason ? btnDanger : { ...btnDanger, opacity: 0.4, cursor: "not-allowed" }}
          >
            Reject Deck
          </button>
        </div>
      </div>
    </div>
  );
}

type CreateDeckModalProps = {
  creators: any[];
  onClose: () => void;
  onCreated: () => void;
};

function CreateDeckModal({ creators, onClose, onCreated }: CreateDeckModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [creatorId, setCreatorId] = useState("");
  const [targetCardCount, setTargetCardCount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [subtopicId, setSubtopicId] = useState("");
  const [taxonomy, setTaxonomy] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getTaxonomy().then(setTaxonomy).catch(() => {});
  }, []);

  const selectedSubject = taxonomy.find((s) => s.id === subjectId);
  const topics = selectedSubject?.topics ?? [];
  const selectedTopic = topics.find((t: any) => t.id === topicId);
  const subtopics = selectedTopic?.subtopics ?? [];

  async function handleCreate() {
    if (!title.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.createContentDeck({
        title: title.trim(),
        description: description.trim() || undefined,
        creatorId: creatorId || undefined,
        targetCardCount: targetCardCount ? parseInt(targetCardCount) : undefined,
        deadline: deadline || undefined,
        subjectId: subjectId || undefined,
        topicId: topicId || undefined,
        subtopicId: subtopicId || undefined,
      });
      onCreated();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={overlay}>
      <div style={{ ...modal, width: 480 }}>
        <h3 style={{ marginBottom: 20, fontSize: 16 }}>Create New Deck</h3>
        <div className="form-group">
          <label>Deck Title *</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Cardiology Basics" />
        </div>
        <div className="form-group">
          <label>Description</label>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </div>
        <div className="form-group">
          <label>Assign to Creator</label>
          <select
            value={creatorId}
            onChange={(e) => setCreatorId(e.target.value)}
            style={{ width: "100%", padding: "10px 14px", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)", fontSize: 14 }}
          >
            <option value="">— Unassigned —</option>
            {creators.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName || c.email}
              </option>
            ))}
          </select>
        </div>
        {/* Taxonomy dropdowns */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div className="form-group">
            <label>Subject</label>
            <select
              value={subjectId}
              onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); setSubtopicId(""); }}
              style={selectStyle}
            >
              <option value="">— None —</option>
              {taxonomy.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Topic</label>
            <select
              value={topicId}
              onChange={(e) => { setTopicId(e.target.value); setSubtopicId(""); }}
              disabled={!subjectId}
              style={selectStyle}
            >
              <option value="">— None —</option>
              {topics.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Subtopic</label>
            <select
              value={subtopicId}
              onChange={(e) => setSubtopicId(e.target.value)}
              disabled={!topicId}
              style={selectStyle}
            >
              <option value="">— None —</option>
              {subtopics.map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="form-group">
            <label>Target Card Count</label>
            <input
              type="number"
              value={targetCardCount}
              onChange={(e) => setTargetCardCount(e.target.value)}
              placeholder="e.g. 50"
            />
          </div>
          <div className="form-group">
            <label>Deadline</label>
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
        </div>
        {error && <p className="error-text">{error}</p>}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
          <button onClick={onClose} style={btnSecondary}>Cancel</button>
          <button onClick={handleCreate} disabled={!title.trim() || saving} style={btnPrimary}>
            {saving ? "Creating..." : "Create Deck"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ContentDecksPage() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [creators, setCreators] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [rejectTarget, setRejectTarget] = useState<Deck | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [actionError, setActionError] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const [d, c] = await Promise.all([api.contentDecks(), api.creators().catch(() => [])]);
      setDecks(d);
      setCreators(c);
    } catch {
      setDecks([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  async function handleAction(deckId: string, action: "approve" | "publish" | "submit" | "start-review") {
    setActionError("");
    try {
      if (action === "approve") await api.approveDeck(deckId);
      else if (action === "publish") await api.publishDeck(deckId);
      else if (action === "submit") await api.submitDeck(deckId);
      else if (action === "start-review") await api.startReview(deckId);
      await loadData();
    } catch (e: any) {
      setActionError(e.message);
    }
  }

  async function handleReject(deckId: string, reason: string) {
    setActionError("");
    try {
      await api.rejectDeck(deckId, reason);
      setRejectTarget(null);
      await loadData();
    } catch (e: any) {
      setActionError(e.message);
    }
  }

  const filtered = decks.filter((d) => {
    const matchStatus = statusFilter === "ALL" || d.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q
      || d.title.toLowerCase().includes(q)
      || (d.creator?.displayName ?? "").toLowerCase().includes(q)
      || (d.creator?.email ?? "").toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const counts = STATUS_ORDER.reduce((acc, s) => {
    acc[s] = decks.filter((d) => d.status === s).length;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1>Content Decks</h1>
          <p>Production pipeline — track all decks from draft to published</p>
        </div>
        <button onClick={() => setShowCreate(true)} style={btnPrimary}>+ New Deck</button>
      </div>

      {/* Search + Status filters */}
      <div style={{ display: "flex", gap: 12, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
        <input
          placeholder="Search decks or creators..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          style={{ padding: "12px 18px", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)", fontSize: 16, minWidth: 260 }}
        />
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 24, flexWrap: "wrap" }}>
        <button
          onClick={() => { setStatusFilter("ALL"); setPage(1); }}
          style={chipStyle(statusFilter === "ALL")}
        >
          All ({decks.length})
        </button>
        {STATUS_ORDER.map((s) => (
          <button
            key={s}
            onClick={() => { setStatusFilter(s); setPage(1); }}
            style={chipStyle(statusFilter === s)}
          >
            {s} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      {actionError && (
        <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: "var(--red)", fontSize: 13 }}>
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="loading">Loading decks...</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No decks found</h3>
          <p>Create a deck or change the filter above</p>
        </div>
      ) : (
        <>
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Deck</th>
                  <th>Creator</th>
                  <th>Cards</th>
                  <th>Target</th>
                  <th>Deadline</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((deck) => (
                  <tr key={deck.id}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 16 }}>{deck.title}</div>
                      {deck.rejectionReason && (
                        <div style={{ fontSize: 14, color: "var(--red)", marginTop: 2 }}>
                          Rejected: {deck.rejectionReason.replace(/_/g, " ")}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 15, color: "var(--text-secondary)" }}>
                      {deck.creator?.displayName || deck.creator?.email || "—"}
                    </td>
                    <td style={{ fontSize: 15 }}>{deck.cardCount}</td>
                    <td style={{ fontSize: 15, color: "var(--text-secondary)" }}>
                      {deck.targetCardCount ?? "—"}
                    </td>
                    <td>
                      <span style={{ fontSize: 15, color: isOverdue(deck.deadline) && deck.status !== "PUBLISHED" ? "var(--red)" : "var(--text-secondary)" }}>
                        {formatDate(deck.deadline)}
                      </span>
                    </td>
                    <td style={{ fontSize: 15, color: "var(--text-secondary)" }}>
                      {formatDate(deck.submittedAt)}
                    </td>
                    <td>
                      <span className={`badge ${STATUS_COLORS[deck.status] ?? "badge-yellow"}`}>
                        {deck.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        {deck.status === "SUBMITTED" && (
                          <button
                            onClick={() => handleAction(deck.id, "start-review")}
                            style={btnSmallPurple}
                          >
                            Start Review
                          </button>
                        )}
                        {deck.status === "UNDER_REVIEW" && (
                          <>
                            <button
                              onClick={() => handleAction(deck.id, "approve")}
                              style={btnSmallGreen}
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setRejectTarget(deck)}
                              style={btnSmallRed}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {deck.status === "APPROVED" && (
                          <button
                            onClick={() => handleAction(deck.id, "publish")}
                            style={btnSmallPurple}
                          >
                            Publish
                          </button>
                        )}
                        {(deck.status === "DRAFT" || deck.status === "REJECTED") && (
                          <button
                            onClick={() => handleAction(deck.id, "submit")}
                            style={btnSmallBlue}
                          >
                            Submit
                          </button>
                        )}
                        {deck.status === "PUBLISHED" && (
                          <span style={{ fontSize: 12, color: "var(--green)" }}>Live</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, fontSize: 13, color: "var(--text-secondary)" }}>
            <span>Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} decks</span>
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={() => setPage(1)} disabled={safePage === 1} style={paginationBtn(false)}>«</button>
              <button onClick={() => setPage(safePage - 1)} disabled={safePage === 1} style={paginationBtn(false)}>‹</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                .reduce<(number | "…")[]>((acc, p, i, arr) => {
                  if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("…");
                  acc.push(p);
                  return acc;
                }, [])
                .map((p, i) =>
                  p === "…" ? (
                    <span key={`e${i}`} style={{ padding: "4px 6px", color: "var(--text-secondary)" }}>…</span>
                  ) : (
                    <button key={p} onClick={() => setPage(p)} style={paginationBtn(p === safePage)}>
                      {p}
                    </button>
                  )
                )}
              <button onClick={() => setPage(safePage + 1)} disabled={safePage === totalPages} style={paginationBtn(false)}>›</button>
              <button onClick={() => setPage(totalPages)} disabled={safePage === totalPages} style={paginationBtn(false)}>»</button>
            </div>
          </div>
        )}
        </>
      )}

      {rejectTarget && (
        <RejectModal
          deck={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onConfirm={(reason) => handleReject(rejectTarget.id, reason)}
        />
      )}
      {showCreate && (
        <CreateDeckModal
          creators={creators}
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); loadData(); }}
        />
      )}
    </div>
  );
}

// ── Inline styles ────────────────────────────────────────────────────────────

const overlay: React.CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100,
};

const modal: React.CSSProperties = {
  background: "var(--bg-card)", border: "1px solid var(--border)",
  borderRadius: 12, padding: 28, width: 420, maxWidth: "90vw",
};

const btnPrimary: React.CSSProperties = {
  background: "var(--accent)", color: "#fff", border: "none",
  borderRadius: 10, padding: "12px 22px", fontSize: 15, fontWeight: 600, cursor: "pointer",
};

const btnSecondary: React.CSSProperties = {
  background: "transparent", color: "var(--text-secondary)",
  border: "1px solid var(--border)", borderRadius: 10,
  padding: "12px 22px", fontSize: 15, cursor: "pointer",
};

const btnDanger: React.CSSProperties = {
  background: "var(--red)", color: "#fff", border: "none",
  borderRadius: 10, padding: "12px 22px", fontSize: 15, fontWeight: 600, cursor: "pointer",
};

const btnSmallGreen: React.CSSProperties = {
  background: "rgba(34,197,94,0.15)", color: "var(--green)",
  border: "none", borderRadius: 8, padding: "8px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer",
};

const btnSmallRed: React.CSSProperties = {
  background: "rgba(239,68,68,0.15)", color: "var(--red)",
  border: "none", borderRadius: 8, padding: "8px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer",
};

const btnSmallPurple: React.CSSProperties = {
  background: "rgba(168,85,247,0.15)", color: "var(--purple)",
  border: "none", borderRadius: 8, padding: "8px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer",
};

const btnSmallBlue: React.CSSProperties = {
  background: "rgba(59,130,246,0.15)", color: "var(--blue)",
  border: "none", borderRadius: 8, padding: "8px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer",
};

const selectStyle: React.CSSProperties = {
  width: "100%", padding: "12px 16px", background: "var(--bg)",
  border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)", fontSize: 15,
};

function chipStyle(active: boolean): React.CSSProperties {
  return {
    padding: "8px 18px", borderRadius: 20, fontSize: 15, fontWeight: 600,
    cursor: "pointer", border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
    background: active ? "rgba(99,102,241,0.15)" : "transparent",
    color: active ? "var(--accent)" : "var(--text-secondary)",
  };
}

function paginationBtn(active: boolean): React.CSSProperties {
  return {
    padding: "8px 14px", borderRadius: 8, fontSize: 14, fontWeight: 500,
    cursor: "pointer", border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
    background: active ? "rgba(99,102,241,0.15)" : "transparent",
    color: active ? "var(--accent)" : "var(--text-secondary)",
    minWidth: 36, textAlign: "center",
  };
}
