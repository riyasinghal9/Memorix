import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Flag, Pencil, Search, X } from "lucide-react";
import { CARD_TYPE_OPTIONS, checkSopGuidelinesDetailed, DECK_STATUS_LABELS, DEFAULT_SOP_SETTINGS, type CardType, type SopSettings } from "@flashcards/shared";
import { api, getRole } from "../api";
import { FlowchartDiagram } from "../components/FlowchartDiagram";
import { InlineCardEditor } from "../components/InlineCardEditor";
import { getCardSummarySections, renderCardSummaryItems } from "../components/PipelineCardSummary";
import { useEducatorWorkspace } from "../context/EducatorWorkspaceContext";

const REJECTION_TAGS = [
  "AMBIGUOUS_FRAMING",
  "MULTI_CONCEPT",
  "INCOMPLETE_ANSWER",
  "SOP_VIOLATION",
  "TAG_MISMATCH",
  "CLINICAL_INACCURACY",
];

const CHECKLIST_KEYS = [
  "singleConcept",
  "clearFraming",
  "completeAnswer",
  "sopMaintained",
  "clinicallyAccurate",
] as const;

const CHECKLIST_LABELS: Record<string, string> = {
  singleConcept: "Single concept only",
  clearFraming: "Clear question framing",
  completeAnswer: "Complete answer provided",
  sopMaintained: "SOP format maintained",
  clinicallyAccurate: "Clinically accurate",
};

type ChecklistState = Record<string, boolean>;
const EMPTY_CHECKLIST: ChecklistState = Object.fromEntries(CHECKLIST_KEYS.map((k) => [k, false]));

type QueueDeck = {
  id: string;
  title: string;
  status: string;
  submittedAt?: string;
  deadline?: string | null;
  targetCardCount?: number;
  subjectId?: string | null;
  topicId?: string | null;
  subtopicId?: string | null;
  creator?: { id: string; email: string; displayName?: string };
  cardCount: number;
};

function isDeckOverdue(deadline?: string | null) {
  if (!deadline) return false;
  return new Date(deadline) < new Date();
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "badge-yellow",
  SUBMITTED: "badge-blue",
  UNDER_REVIEW: "badge-purple",
  IN_REVIEW: "badge-purple",
  REJECTED: "badge-red",
  READY_FOR_EDUCATOR: "badge-blue",
  SENT_TO_EDUCATOR: "badge-purple",
  EDUCATOR_APPROVED: "badge-green",
  APPROVED: "badge-green",
  PUBLISHED: "badge-green",
};

type ReviewCard = {
  id: string;
  front: string;
  back: string;
  category: string;
  cardType: string;
  cardStatus: string;
  rejectionTag?: string;
  rejectionNote?: string;
};

function formatDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

type RejectCardPopoverProps = {
  sopIssueMessages?: string[];
  onReject: (tag: string, note?: string) => void;
  onClose: () => void;
};

function RejectCardPopover({ sopIssueMessages = [], onReject, onClose }: RejectCardPopoverProps) {
  const [tag, setTag] = useState(sopIssueMessages.length > 0 ? "SOP_VIOLATION" : "");
  const [note, setNote] = useState("");
  return (
    <div style={{
      position: "absolute", top: 36, right: 0, zIndex: 50,
      background: "var(--bg-card)", border: "1px solid var(--border)",
      borderRadius: 10, padding: 14, width: 280,
      boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
    }}>
      <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 10, color: "var(--text-secondary)" }}>Select rejection reason:</p>
      {REJECTION_TAGS.map((t) => (
        <label key={t} style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 7, cursor: "pointer", fontSize: 12 }}>
          <input type="radio" name="reject-tag" value={t} checked={tag === t} onChange={() => setTag(t)} />
          {t.replace(/_/g, " ")}
        </label>
      ))}
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional revision note..."
        rows={2}
        style={{ width: "100%", marginTop: 6, padding: "6px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 12 }}
      />
      {sopIssueMessages.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setTag("SOP_VIOLATION");
            setNote(sopIssueMessages.join(" "));
          }}
          style={{ marginTop: 6, padding: "3px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "transparent", color: "var(--accent)", fontSize: 11, fontWeight: 600, cursor: "pointer" }}
        >
          Insert {sopIssueMessages.length} SOP issue{sopIssueMessages.length === 1 ? "" : "s"}
        </button>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button onClick={onClose} style={btnSmallSecondary}>Cancel</button>
        <button
          disabled={!tag}
          onClick={() => tag && onReject(tag, note.trim() || undefined)}
          style={tag ? btnSmallRed : { ...btnSmallRed, opacity: 0.4, cursor: "not-allowed" }}
        >
          Reject
        </button>
      </div>
    </div>
  );
}

export function ReviewQueuePage() {
  const navigate = useNavigate();
  const [queue, setQueue] = useState<QueueDeck[]>([]);
  const [selectedDeck, setSelectedDeck] = useState<QueueDeck | null>(null);
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [cardsLoading, setCardsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checklist, setChecklist] = useState<ChecklistState>({ ...EMPTY_CHECKLIST });

  async function updateChecklist(key: string, value: boolean) {
    const next = { ...checklist, [key]: value };
    setChecklist(next);
    if (selectedDeck) {
      try {
        await api.saveChecklist(selectedDeck.id, next as any);
      } catch { /* best-effort persist */ }
    }
  }

  const [rejectPopoverFor, setRejectPopoverFor] = useState<string | null>(null);
  const [showRejectMenu, setShowRejectMenu] = useState(false);
  const [dupResults, setDupResults] = useState<Record<string, any[]>>({});
  const [dupLoading, setDupLoading] = useState<string | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [versionResults, setVersionResults] = useState<Record<string, any[]>>({});
  const [versionLoading, setVersionLoading] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deckActionLoading, setDeckActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [sopSettings, setSopSettings] = useState<SopSettings>(DEFAULT_SOP_SETTINGS);
  const { activeTrackId, activeSsSubject } = useEducatorWorkspace();
  const userRole = getRole();
  const isEducatorUser = userRole === "EDUCATOR";
  const [flagPopoverFor, setFlagPopoverFor] = useState<string | null>(null);
  const [flagDraftNote, setFlagDraftNote] = useState("");
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [crossDeckPyqCards, setCrossDeckPyqCards] = useState<any[]>([]);
  const [taxonomy, setTaxonomy] = useState<any[]>([]);
  const [queueSearch, setQueueSearch] = useState("");
  const [queueStatusFilter, setQueueStatusFilter] = useState("ALL");
  const [queueDueFilter, setQueueDueFilter] = useState<"ALL" | "OVERDUE" | "HAS_DEADLINE">("ALL");
  const [queueSort, setQueueSort] = useState<"DEADLINE" | "SUBMITTED" | "TITLE">("SUBMITTED");

  useEffect(() => {
    api.sopSettings().then(setSopSettings).catch(() => {});
  }, []);

  useEffect(() => {
    loadQueue();
    api.getTaxonomy(activeTrackId || undefined).then(setTaxonomy).catch(() => setTaxonomy([]));
  }, [activeTrackId, activeSsSubject]);

  async function loadQueue() {
    setLoading(true);
    try {
      const q = await api.reviewQueue({
        educatorTrackId: activeTrackId || undefined,
        ssSubject: activeSsSubject || undefined,
      });
      setQueue(q);
    } catch {
      setQueue([]);
    } finally {
      setLoading(false);
    }
  }

  async function selectDeck(deck: QueueDeck) {
    setSelectedDeck(deck);
    setEditingCardId(null);
    setRejectPopoverFor(null);
    setShowRejectMenu(false);
    setError("");
    // Load checklist from server
    try {
      const cl = await api.getChecklist(deck.id);
      setChecklist({
        singleConcept: cl.singleConcept ?? false,
        clearFraming: cl.clearFraming ?? false,
        completeAnswer: cl.completeAnswer ?? false,
        sopMaintained: cl.sopMaintained ?? false,
        clinicallyAccurate: cl.clinicallyAccurate ?? false,
      });
    } catch {
      setChecklist({ ...EMPTY_CHECKLIST });
    }
    setCardsLoading(true);
    try {
      const [c, authoringContext] = await Promise.all([
        api.contentDeckCards(deck.id),
        api.contentDeckAuthoringContext(deck.id).catch(() => null),
      ]);
      setCards(c);
      setCrossDeckPyqCards(authoringContext?.crossDeckPyqCards ?? []);
    } catch {
      setCards([]);
    } finally {
      setCardsLoading(false);
    }
  }

  async function handleCardApprove(cardId: string) {
    setActionLoading(cardId);
    setError("");
    try {
      await api.approveCard(cardId);
      setCards((prev) => prev.map((c) => c.id === cardId ? { ...c, cardStatus: "APPROVED", rejectionTag: undefined } : c));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCardReject(cardId: string, tag: string, note?: string) {
    setActionLoading(cardId);
    setRejectPopoverFor(null);
    setError("");
    try {
      await api.rejectCard(cardId, tag, note);
      setCards((prev) => prev.map((c) => c.id === cardId ? { ...c, cardStatus: "REJECTED", rejectionTag: tag, rejectionNote: note } : c));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCheckDuplicates(cardId: string, question: string) {
    if (dupResults[cardId]) { setDupResults((p) => { const n = { ...p }; delete n[cardId]; return n; }); return; }
    setDupLoading(cardId);
    try {
      const matches = await api.checkDuplicates(question);
      setDupResults((p) => ({ ...p, [cardId]: matches }));
    } catch { /* ignore */ } finally { setDupLoading(null); }
  }

  async function handleBulkApprove() {
    const pending = cards.filter((c) => c.cardStatus === "DRAFT");
    if (pending.length === 0) return;
    setBulkLoading(true);
    setError("");
    try {
      for (const card of pending) {
        await api.approveCard(card.id);
      }
      setCards((prev) => prev.map((c) => c.cardStatus === "DRAFT" ? { ...c, cardStatus: "APPROVED" } : c));
    } catch (e: any) {
      setError(e.message);
      // Reload to get correct state after partial success
      if (selectedDeck) {
        const c = await api.contentDeckCards(selectedDeck.id);
        setCards(c);
      }
    } finally { setBulkLoading(false); }
  }

  async function handleViewVersions(cardId: string) {
    if (versionResults[cardId]) { setVersionResults((p) => { const n = { ...p }; delete n[cardId]; return n; }); return; }
    setVersionLoading(cardId);
    try {
      const versions = await api.cardVersions(cardId);
      setVersionResults((p) => ({ ...p, [cardId]: versions }));
    } catch { /* ignore */ } finally { setVersionLoading(null); }
  }

  async function handleApproveDeck() {
    if (!selectedDeck) return;
    setDeckActionLoading(true);
    setError("");
    try {
      await api.approveDeck(selectedDeck.id);
      await loadQueue();
      setSelectedDeck(null);
      setCards([]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDeckActionLoading(false);
    }
  }

  async function handleRejectDeck(reason: string) {
    if (!selectedDeck) return;
    setDeckActionLoading(true);
    setError("");
    try {
      await api.rejectDeck(selectedDeck.id, reason);
      await loadQueue();
      setSelectedDeck(null);
      setCards([]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDeckActionLoading(false);
    }
  }

  async function handleDeckStageAction(action: "send-to-educator" | "educator-approve" | "publish") {
    if (!selectedDeck) return;
    setDeckActionLoading(true);
    setError("");
    try {
      if (action === "send-to-educator") await api.sendDeckToEducator(selectedDeck.id);
      else if (action === "educator-approve") await api.educatorApproveDeck(selectedDeck.id);
      else await api.publishDeck(selectedDeck.id);
      await loadQueue();
      setSelectedDeck(null);
      setCards([]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDeckActionLoading(false);
    }
  }

  const approvedCount = cards.filter((c) => c.cardStatus === "APPROVED").length;
  const rejectedCount = cards.filter((c) => c.cardStatus === "REJECTED").length;
  const pendingCount = cards.filter((c) => c.cardStatus === "DRAFT").length;
  const allCardsApproved = cards.length > 0 && approvedCount === cards.length;
  const checklistComplete = CHECKLIST_KEYS.every((k) => checklist[k]);

  const filteredQueue = queue
    .filter((deck) => {
      const q = queueSearch.trim().toLowerCase();
      if (q) {
        const creatorText = (deck.creator?.displayName || deck.creator?.email || "").toLowerCase();
        if (!deck.title.toLowerCase().includes(q) && !creatorText.includes(q)) return false;
      }
      if (queueStatusFilter !== "ALL" && deck.status !== queueStatusFilter) return false;
      if (queueDueFilter === "OVERDUE" && !isDeckOverdue(deck.deadline)) return false;
      if (queueDueFilter === "HAS_DEADLINE" && !deck.deadline) return false;
      return true;
    })
    .sort((a, b) => {
      if (queueSort === "TITLE") return a.title.localeCompare(b.title);
      if (queueSort === "DEADLINE") {
        if (!a.deadline && !b.deadline) return 0;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      return new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime();
    });

  return (
    <div>
      <div className="page-header" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button
          type="button"
          onClick={() => {
            if (selectedDeck) {
              setSelectedDeck(null);
              setCards([]);
            } else {
              navigate("/content/decks");
            }
          }}
          aria-label={selectedDeck ? "Back to review queue decks" : "Back to Deck Pipeline"}
          title={selectedDeck ? "Back to deck list" : "Back to Deck Pipeline"}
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
        <div>
          <h1 style={{ margin: 0 }}>{isEducatorUser ? "Educator Final Approval" : "Review Queue"}</h1>
          {isEducatorUser && (
            <p style={{ margin: "2px 0 0" }}>
              Decks awaiting your final sign-off. Approve the deck for admin publishing, or flag individual cards with a quick note.
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)", fontSize: 13 }}>Loading...</div>
      ) : queue.length === 0 ? (
        <div className="card" style={{ padding: 32, textAlign: "center" }}>
          <div style={{ fontSize: 24, marginBottom: 8 }}>✓</div>
          <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>Queue is clear</div>
        </div>
      ) : !selectedDeck ? (
        <>
          <div className="card pipeline-filter-card" style={{ marginBottom: 14 }} data-testid="review-queue-filters">
            <div className="pipeline-filter-grid">
              <div className="form-group">
                <div className="pipeline-search-wrap">
                  <Search size={15} className="pipeline-search-icon" aria-hidden="true" />
                  <input
                    type="search"
                    className="create-card-input pipeline-search-input"
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Search decks or creators..."
                    aria-label="Search review queue"
                  />
                </div>
              </div>
              <div className="form-group">
                <select
                  aria-label="Filter by status"
                  className="create-card-input"
                  value={queueStatusFilter}
                  onChange={(e) => setQueueStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="UNDER_REVIEW">Under Review</option>
                  <option value="SUBMITTED">Submitted</option>
                  <option value="READY_FOR_EDUCATOR">Ready for Educator</option>
                  <option value="SENT_TO_EDUCATOR">Sent to Educator</option>
                  <option value="EDUCATOR_APPROVED">Educator Approved</option>
                </select>
              </div>
              <div className="form-group">
                <select
                  aria-label="Filter by deadline"
                  className="create-card-input"
                  value={queueDueFilter}
                  onChange={(e) => setQueueDueFilter(e.target.value as "ALL" | "OVERDUE" | "HAS_DEADLINE")}
                >
                  <option value="ALL">All Deadlines</option>
                  <option value="OVERDUE">Overdue Only</option>
                  <option value="HAS_DEADLINE">Has Deadline</option>
                </select>
              </div>
              <div className="form-group">
                <select
                  aria-label="Sort decks"
                  className="create-card-input"
                  value={queueSort}
                  onChange={(e) => setQueueSort(e.target.value as "DEADLINE" | "SUBMITTED" | "TITLE")}
                >
                  <option value="SUBMITTED">Sort: Submitted</option>
                  <option value="DEADLINE">Sort: Earliest Deadline</option>
                  <option value="TITLE">Sort: Title</option>
                </select>
              </div>
            </div>
          </div>
          {filteredQueue.length === 0 ? (
            <div className="card" style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)", fontSize: 13 }}>
              No decks match the selected filters.
            </div>
          ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
            {filteredQueue.map((deck) => {
              const overdue = isDeckOverdue(deck.deadline);
              return (
              <div
                key={deck.id}
                onClick={() => selectDeck(deck)}
                className="card"
                style={{ cursor: "pointer", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 6 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <strong style={{ fontSize: 15 }}>{deck.title}</strong>
                  <span className={`badge pipeline-status-badge ${STATUS_COLORS[deck.status] ?? "badge-yellow"}`} style={{ fontSize: 11 }}>
                    {DECK_STATUS_LABELS[deck.status] ?? deck.status}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  {deck.creator?.displayName || deck.creator?.email || "Unknown"} · {deck.cardCount} cards
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-tertiary)", display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span>Submitted {formatDate(deck.submittedAt)}</span>
                  <span>·</span>
                  <span style={overdue ? { color: "var(--red, #dc2626)", fontWeight: 600 } : undefined}>
                    {deck.deadline ? `Due ${formatDate(deck.deadline)}${overdue ? " (Overdue)" : ""}` : "No deadline"}
                  </span>
                </div>
              </div>
              );
            })}
          </div>
          )}
        </>
      ) : (
        <div>
          {/* Horizontal deck switcher strip */}
          <div
            data-testid="review-queue-horizontal-decks"
            style={{
              display: "flex",
              gap: 10,
              overflowX: "auto",
              paddingBottom: 8,
              marginBottom: 14,
            }}
          >
            {queue.map((deck) => {
              const active = selectedDeck.id === deck.id;
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => selectDeck(deck)}
                  style={{
                    flex: "0 0 auto",
                    textAlign: "left",
                    padding: "10px 14px",
                    borderRadius: 10,
                    border: `1.5px solid ${active ? "var(--accent)" : "var(--border)"}`,
                    background: active ? "rgba(13,148,136,0.08)" : "var(--bg-card)",
                    color: "var(--text)",
                    cursor: "pointer",
                    minWidth: 210,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 2 }}>{deck.title}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                    {deck.cardCount} cards · {DECK_STATUS_LABELS[deck.status] ?? deck.status}
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            {/* Deck header */}
            {(() => {
              const selectedSubject = taxonomy.find((s: any) => s.id === selectedDeck.subjectId);
              const selectedTopic = selectedSubject?.topics?.find((t: any) => t.id === selectedDeck.topicId);
              const selectedSubtopic = selectedTopic?.subtopics?.find((st: any) => st.id === selectedDeck.subtopicId);
              return (
            <div className="card" style={{ marginBottom: 12, padding: "14px 18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{selectedDeck.title}</div>
                    <span className={`badge pipeline-status-badge ${STATUS_COLORS[selectedDeck.status] ?? "badge-yellow"}`} style={{ fontSize: 11 }}>
                      {DECK_STATUS_LABELS[selectedDeck.status] ?? selectedDeck.status}
                    </span>
                    <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      · {selectedDeck.creator?.displayName || selectedDeck.creator?.email} · {selectedDeck.cardCount} cards
                      {selectedDeck.targetCardCount ? ` / ${selectedDeck.targetCardCount}` : ""}
                    </span>
                  </div>
                  <div className="pipeline-detail-taxonomy" style={{ marginTop: 6 }}>
                    <span>Subject: <strong>{selectedSubject?.name ?? "—"}</strong></span>
                    <span className="pipeline-detail-taxonomy-arrow" aria-hidden="true">→</span>
                    <span>Topic: <strong>{selectedTopic?.name ?? "—"}</strong></span>
                    <span className="pipeline-detail-taxonomy-arrow" aria-hidden="true">→</span>
                    <span>Subtopic: <strong>{selectedSubtopic?.name ?? "—"}</strong></span>
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <div style={statPill("#22c55e")}>✓ {approvedCount} approved</div>
                    <div style={statPill("#ef4444")}>✗ {rejectedCount} rejected</div>
                    <div style={statPill("#6366f1")}>◷ {pendingCount} pending</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {isEducatorUser ? (
                    selectedDeck.status === "SENT_TO_EDUCATOR" ? (
                      <button
                        onClick={() => handleDeckStageAction("educator-approve")}
                        disabled={deckActionLoading}
                        style={btnGreen}
                      >
                        {deckActionLoading ? "..." : "Approve Deck"}
                      </button>
                    ) : (
                      <span className="badge badge-green">Approved for Publishing</span>
                    )
                  ) : (
                    <>
                      {["SUBMITTED", "UNDER_REVIEW", "IN_REVIEW"].includes(selectedDeck.status) && (
                        <button
                          onClick={handleApproveDeck}
                          disabled={deckActionLoading || !allCardsApproved}
                          style={{ ...btnGreen, ...(!allCardsApproved ? { opacity: 0.5, cursor: "not-allowed" } : {}) }}
                          title={!allCardsApproved ? "Approve all cards before approving the deck" : ""}
                        >
                          {deckActionLoading ? "..." : "Approve for Educator"}
                        </button>
                      )}
                      {["READY_FOR_EDUCATOR", "APPROVED"].includes(selectedDeck.status) && (
                        <button
                          onClick={() => handleDeckStageAction("send-to-educator")}
                          disabled={deckActionLoading}
                          style={btnGreen}
                        >
                          {deckActionLoading ? "..." : "Send to Educator"}
                        </button>
                      )}
                      {selectedDeck.status === "SENT_TO_EDUCATOR" && (
                        <button
                          onClick={() => handleDeckStageAction("educator-approve")}
                          disabled={deckActionLoading}
                          style={btnGreen}
                        >
                          {deckActionLoading ? "..." : "Mark Educator Approved"}
                        </button>
                      )}
                      {selectedDeck.status === "EDUCATOR_APPROVED" && userRole === "ADMIN" && (
                        <button
                          onClick={() => handleDeckStageAction("publish")}
                          disabled={deckActionLoading}
                          style={btnGreen}
                        >
                          {deckActionLoading ? "..." : "Publish Deck"}
                        </button>
                      )}
                    </>
                  )}
                  {!isEducatorUser && (
                  <div style={{ position: "relative" }}>
                    <button
                      onClick={() => setShowRejectMenu((p) => !p)}
                      disabled={deckActionLoading}
                      style={btnRed}
                    >
                      Reject Deck ▾
                    </button>
                    {showRejectMenu && (
                      <div style={{ position: "absolute", right: 0, top: "calc(100% + 4px)", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,.15)", zIndex: 20, minWidth: 220, padding: "6px 0" }}>
                        {REJECTION_TAGS.map((tag) => (
                          <button
                            key={tag}
                            onClick={() => { setShowRejectMenu(false); handleRejectDeck(tag); }}
                            style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 14px", background: "none", border: "none", color: "var(--text)", fontSize: 13, cursor: "pointer" }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg)")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
                          >
                            {tag.replace(/_/g, " ")}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
                </div>
              </div>
            </div>
              );
            })()}

            {error && (
              <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 12, color: "var(--red)", fontSize: 13 }}>
                {error}
              </div>
            )}

            {/* Cards list — exact Deck Pipeline card layout */}
            {cardsLoading ? (
              <div className="loading">Loading cards...</div>
            ) : cards.length === 0 ? (
              <div className="card" style={{ padding: 32, textAlign: "center", color: "var(--text-secondary)" }}>No cards in this deck</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {cards.map((card, idx) => {
                  const cardNumber = idx + 1;
                  const typeLabel = CARD_TYPE_OPTIONS.find((o) => o.value === card.cardType)?.label ?? "Basic Q&A";
                  const cAny = card as any;
                  const { explanationItem, detailItems, classificationItems } = getCardSummarySections(cAny);
                  const cardIssues = checkSopGuidelinesDetailed({
                    cardType: card.cardType as CardType,
                    front: card.front,
                    back: card.back,
                    explanation: cAny.explanation ?? "",
                    reference: cAny.reference ?? "",
                    clozeText: cAny.clozeText ?? "",
                    caseStem: cAny.caseStem ?? "",
                    imageOcclusions: Array.isArray(cAny.cardData?.image?.occlusions) ? cAny.cardData.image.occlusions : undefined,
                    table: card.cardType === "table" ? cAny.cardData?.table : undefined,
                    flowchart: card.cardType === "flowchart" ? cAny.cardData?.flowchart : undefined,
                    difficultyTag: cAny.difficultyTag ?? null,
                  }, sopSettings);
                  const hasSeriousError = cardIssues.some((i) => i.severity === "error");

                  return (
                    <div key={card.id} className="card pipeline-card-item">
                      {editingCardId === card.id ? (
                        <InlineCardEditor
                          card={card}
                          cardNumber={cardNumber}
                          sopSettings={sopSettings}
                          scopeCards={cards}
                          crossDeckPyqCards={crossDeckPyqCards}
                          onCancel={() => setEditingCardId(null)}
                          onSaved={(updated) => {
                            setCards((prev) => prev.map((c) => (c.id === card.id ? updated : c)));
                            setEditingCardId(null);
                          }}
                        />
                      ) : (
                        <>
                      <div className="pipeline-card-body">
                        <div className="pipeline-card-main">
                          <div className="pipeline-card-top-left">
                            <span className="pipeline-card-index">{cardNumber}.</span>
                            <div className="pipeline-card-qa">
                              <div className="pipeline-card-qa-inline">
                                <div className="pipeline-card-qa-row is-question-pair">
                                  <span className="pipeline-card-qa-label">Q.</span>
                                  <div className="pipeline-card-qa-text is-question">
                                    {(card.cardType === "cloze" ? cAny.clozeText ?? card.front : card.front) || "—"}
                                  </div>
                                </div>
                                <div className="pipeline-card-qa-row is-answer-pair">
                                  <span className="pipeline-card-qa-label">A.</span>
                                  <div className="pipeline-card-qa-text">
                                    {card.back || "—"}
                                  </div>
                                </div>
                              </div>
                              {explanationItem && renderCardSummaryItems([explanationItem], "pipeline-card-explanation-row", true)}
                              {renderCardSummaryItems(detailItems, "pipeline-card-summary", true)}
                            </div>
                          </div>
                        </div>

                        <div className="pipeline-card-right">
                          <div className="pipeline-card-header-right">
                            <span className="pipeline-card-type">{typeLabel}</span>
                            <span className={`badge pipeline-status-badge ${card.cardStatus === "APPROVED" ? "badge-green" : card.cardStatus === "REJECTED" ? "badge-red" : "badge-yellow"}`}>
                              {card.cardStatus === "APPROVED" ? "Approved" : card.cardStatus === "REJECTED" ? "Rejected" : "Pending"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFlagPopoverFor(flagPopoverFor === card.id ? null : card.id);
                                setFlagDraftNote(cAny.flagNote ?? "");
                              }}
                              title="Flag card with quick note"
                              aria-label={`Flag card ${cardNumber}`}
                              className="pipeline-icon-btn"
                              style={cAny.flagNote ? { color: "#d97706", borderColor: "rgba(217,119,6,0.5)" } : undefined}
                            >
                              <Flag size={13} aria-hidden="true" />
                            </button>
                            {!isEducatorUser && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditingCardId(card.id)}
                                  disabled={editingCardId !== null}
                                  title="Edit card"
                                  aria-label={`Edit card ${cardNumber}`}
                                  className="pipeline-icon-btn"
                                >
                                  <Pencil size={13} aria-hidden="true" />
                                </button>
                                {card.cardStatus !== "REJECTED" && (
                                  <div style={{ position: "relative" }}>
                                    <button
                                      type="button"
                                      onClick={() => setRejectPopoverFor(rejectPopoverFor === card.id ? null : card.id)}
                                      disabled={actionLoading === card.id}
                                      title="Reject card"
                                      aria-label={`Reject card ${cardNumber}`}
                                      className="pipeline-icon-btn is-reject"
                                    >
                                      <X size={14} aria-hidden="true" />
                                    </button>
                                    {rejectPopoverFor === card.id && (
                                      <RejectCardPopover
                                        sopIssueMessages={cardIssues.map((i) => i.message)}
                                        onReject={(tag, note) => handleCardReject(card.id, tag, note)}
                                        onClose={() => setRejectPopoverFor(null)}
                                      />
                                    )}
                                  </div>
                                )}
                                {card.cardStatus !== "APPROVED" && (
                                  <button
                                    type="button"
                                    onClick={() => handleCardApprove(card.id)}
                                    disabled={actionLoading === card.id}
                                    title="Approve card"
                                    aria-label={`Approve card ${cardNumber}`}
                                    className="pipeline-icon-btn is-approve"
                                  >
                                    <Check size={14} aria-hidden="true" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                          {renderCardSummaryItems(classificationItems, "pipeline-card-classification")}
                          <div style={{ display: "flex", gap: 6, marginTop: 6, justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              onClick={() => handleCheckDuplicates(card.id, card.front)}
                              disabled={dupLoading === card.id}
                              style={{ ...btnSmallSecondary, fontSize: 11, padding: "2px 8px" }}
                            >
                              {dupLoading === card.id ? "..." : dupResults[card.id] ? "Hide Dupes" : "Check Dupes"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleViewVersions(card.id)}
                              disabled={versionLoading === card.id}
                              style={{ ...btnSmallSecondary, fontSize: 11, padding: "2px 8px" }}
                            >
                              {versionLoading === card.id ? "..." : versionResults[card.id] ? "Hide History" : "History"}
                            </button>
                          </div>
                        </div>
                      </div>

                      {card.cardType === "flowchart" && cAny.cardData?.flowchart && (
                        <div style={{ marginTop: 10 }}>
                          <FlowchartDiagram value={cAny.cardData.flowchart} />
                        </div>
                      )}
                      {card.cardType === "table" && cAny.cardData?.table && (
                        <div className="card-preview-table-scroll" style={{ marginTop: 10 }}>
                          <table className="card-preview-table">
                            <tbody>
                              {[cAny.cardData.table.columns, ...cAny.cardData.table.rows].map((row: string[], rowIndex: number) => (
                                <tr key={rowIndex}>
                                  {cAny.cardData.table.columns.map((_: string, columnIndex: number) => {
                                    const merge = cAny.cardData.table.merges?.find((item: any) =>
                                      rowIndex >= item.rowIndex
                                      && rowIndex < item.rowIndex + item.rowSpan
                                      && columnIndex >= item.columnIndex
                                      && columnIndex < item.columnIndex + item.columnSpan
                                    );
                                    if (merge && (merge.rowIndex !== rowIndex || merge.columnIndex !== columnIndex)) return null;
                                    const Cell = rowIndex === 0 ? "th" : "td";
                                    return <Cell key={columnIndex} rowSpan={merge?.rowSpan} colSpan={merge?.columnSpan}>{row[columnIndex] ?? ""}</Cell>;
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {cAny.imageUrl && (
                        <img src={cAny.imageUrl} alt="Card reference" style={{ display: "block", maxWidth: "100%", maxHeight: 220, objectFit: "contain", marginTop: 10 }} />
                      )}

                      {cardIssues.length > 0 && (
                        <div
                          role="alert"
                          style={{
                            marginTop: 10,
                            padding: "10px 12px",
                            borderRadius: 8,
                            border: `1px solid ${hasSeriousError ? "rgba(239,68,68,0.35)" : "rgba(217,119,6,0.35)"}`,
                            background: hasSeriousError ? "rgba(239,68,68,0.08)" : "rgba(217,119,6,0.08)",
                            fontSize: 12.5,
                            color: hasSeriousError ? "var(--red, #dc2626)" : "#b45309",
                          }}
                        >
                          <ul style={{ margin: "0 0 0 18px", padding: 0 }}>
                            {cardIssues.map((issue, iIdx) => (
                              <li key={`${issue.field}-${iIdx}`}>
                                <strong style={{ textTransform: "capitalize" }}>{issue.field}:</strong> {issue.message}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {dupResults[card.id] && (
                        <div style={{ marginTop: 8, padding: "8px 10px", background: "var(--bg)", borderRadius: 6, fontSize: 12 }}>
                          {dupResults[card.id].length === 0 ? (
                            <span style={{ color: "var(--green)" }}>No duplicates found ✓</span>
                          ) : (
                            <>
                              <div style={{ fontWeight: 600, color: "var(--yellow)", marginBottom: 6 }}>
                                {dupResults[card.id].length} potential duplicate{dupResults[card.id].length > 1 ? "s" : ""}:
                              </div>
                              {dupResults[card.id].map((d: any, i: number) => (
                                <div key={i} style={{ marginBottom: 4, color: "var(--text-secondary)" }}>
                                  • {d.front.slice(0, 80)}{d.front.length > 80 ? "…" : ""}{" "}
                                  <span style={{ color: "var(--text-tertiary)" }}>({d.matchScore}% match · {d.deckTitle})</span>
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                      )}

                      {versionResults[card.id] && (
                        <div style={{ marginTop: 8, padding: "8px 10px", background: "var(--bg)", borderRadius: 6, fontSize: 12 }}>
                          {versionResults[card.id].length === 0 ? (
                            <span style={{ color: "var(--text-secondary)" }}>No edit history</span>
                          ) : (
                            <>
                              <div style={{ fontWeight: 600, color: "var(--blue)", marginBottom: 6 }}>
                                {versionResults[card.id].length} version{versionResults[card.id].length > 1 ? "s" : ""}:
                              </div>
                              {versionResults[card.id].map((v: any, i: number) => (
                                <div key={i} style={{ marginBottom: 6, paddingBottom: 6, borderBottom: i < versionResults[card.id].length - 1 ? "1px solid var(--border)" : "none" }}>
                                  <div style={{ color: "var(--text-secondary)" }}>
                                    <strong>Q:</strong> {v.front?.slice(0, 60)}{(v.front?.length ?? 0) > 60 ? "…" : ""}
                                  </div>
                                  <div style={{ color: "var(--text-tertiary)", fontSize: 11, marginTop: 2 }}>
                                    {new Date(v.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                    {v.editedBy && ` · by ${v.editedBy}`}
                                  </div>
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                      )}

                      {flagPopoverFor === card.id && (
                        <div style={{ marginTop: 10, padding: 10, borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <input
                            value={flagDraftNote}
                            onChange={(e) => setFlagDraftNote(e.target.value)}
                            placeholder="Add quick flag note for this card..."
                            style={{ flex: 1, minWidth: 200, padding: "6px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-card)", color: "var(--text)", fontSize: 12.5 }}
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await api.flagCard(card.id, flagDraftNote.trim() || null);
                                setCards((prev) => prev.map((c) => c.id === card.id ? { ...c, flagNote: res.flagNote } : c));
                                setFlagPopoverFor(null);
                              } catch (e: any) {
                                setError(e.message);
                              }
                            }}
                            style={btnSmallGreen}
                          >
                            Save Flag
                          </button>
                        </div>
                      )}

                      {cAny.flagNote && flagPopoverFor !== card.id && (
                        <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: "rgba(217,119,6,0.1)", border: "1px solid rgba(217,119,6,0.3)", color: "#b45309", fontSize: 12.5 }}>
                          <strong>Flagged note:</strong> {cAny.flagNote}
                        </div>
                      )}

                      {card.cardStatus === "REJECTED" && (card.rejectionTag || card.rejectionNote) && (
                        <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: "rgba(239,68,68,0.08)", color: "var(--text-secondary)", fontSize: 12.5 }}>
                          {card.rejectionTag && <div><b>Rejection reason:</b> {card.rejectionTag.replace(/_/g, " ")}</div>}
                          {card.rejectionNote && <div style={{ marginTop: 4 }}><b>Reviewer note:</b> {card.rejectionNote}</div>}
                        </div>
                      )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const btnGreen: React.CSSProperties = {
  background: "rgba(34,197,94,0.15)", color: "var(--green)",
  border: "1px solid rgba(34,197,94,0.3)", borderRadius: 8,
  padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer",
};

const btnRed: React.CSSProperties = {
  background: "rgba(239,68,68,0.15)", color: "var(--red)",
  border: "1px solid rgba(239,68,68,0.3)", borderRadius: 8,
  padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer",
};

const btnSmallGreen: React.CSSProperties = {
  background: "rgba(34,197,94,0.15)", color: "var(--green)",
  border: "none", borderRadius: 6, padding: "5px 10px", fontSize: 13, cursor: "pointer",
};

const btnSmallRed: React.CSSProperties = {
  background: "rgba(239,68,68,0.15)", color: "var(--red)",
  border: "none", borderRadius: 6, padding: "5px 10px", fontSize: 13, cursor: "pointer",
};

const btnSmallSecondary: React.CSSProperties = {
  background: "transparent", color: "var(--text-secondary)",
  border: "1px solid var(--border)", borderRadius: 6,
  padding: "5px 10px", fontSize: 12, cursor: "pointer",
};

function statPill(color: string): React.CSSProperties {
  return {
    fontSize: 12, fontWeight: 600, color,
    background: `${color}20`, padding: "3px 10px", borderRadius: 12,
  };
}
