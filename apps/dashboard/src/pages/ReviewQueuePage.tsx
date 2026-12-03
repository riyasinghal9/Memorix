import { useEffect, useState } from "react";
import { api } from "../api";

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
  targetCardCount?: number;
  creator?: { id: string; email: string; displayName?: string };
  cardCount: number;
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
  onReject: (tag: string, note?: string) => void;
  onClose: () => void;
};

function RejectCardPopover({ onReject, onClose }: RejectCardPopoverProps) {
  const [tag, setTag] = useState("");
  return (
    <div style={{
      position: "absolute", top: 36, right: 0, zIndex: 50,
      background: "var(--bg-card)", border: "1px solid var(--border)",
      borderRadius: 10, padding: 14, width: 260,
      boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
    }}>
      <p style={{ fontSize: 12, fontWeight: 600, marginBottom: 10, color: "var(--text-secondary)" }}>Select rejection reason:</p>
      {REJECTION_TAGS.map((t) => (
        <label key={t} style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 7, cursor: "pointer", fontSize: 12 }}>
          <input type="radio" name="reject-tag" value={t} checked={tag === t} onChange={() => setTag(t)} />
          {t.replace(/_/g, " ")}
        </label>
      ))}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button onClick={onClose} style={btnSmallSecondary}>Cancel</button>
        <button
          disabled={!tag}
          onClick={() => tag && onReject(tag)}
          style={tag ? btnSmallRed : { ...btnSmallRed, opacity: 0.4, cursor: "not-allowed" }}
        >
          Reject
        </button>
      </div>
    </div>
  );
}

export function ReviewQueuePage() {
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

  useEffect(() => {
    loadQueue();
  }, []);

  async function loadQueue() {
    setLoading(true);
    try {
      const q = await api.reviewQueue();
      setQueue(q);
    } catch {
      setQueue([]);
    } finally {
      setLoading(false);
    }
  }

  async function selectDeck(deck: QueueDeck) {
    setSelectedDeck(deck);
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
      const c = await api.contentDeckCards(deck.id);
      setCards(c);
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

  async function handleCardReject(cardId: string, tag: string) {
    setActionLoading(cardId);
    setRejectPopoverFor(null);
    setError("");
    try {
      await api.rejectCard(cardId, tag);
      setCards((prev) => prev.map((c) => c.id === cardId ? { ...c, cardStatus: "REJECTED", rejectionTag: tag } : c));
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

  const approvedCount = cards.filter((c) => c.cardStatus === "APPROVED").length;
  const rejectedCount = cards.filter((c) => c.cardStatus === "REJECTED").length;
  const pendingCount = cards.filter((c) => c.cardStatus === "DRAFT").length;
  const checklistComplete = CHECKLIST_KEYS.every((k) => checklist[k]);

  return (
    <div>
      <div className="page-header">
        <h1>Review Queue</h1>
        <p>Submitted decks awaiting review — target 20–40 seconds per card</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 20, alignItems: "start" }}>
        {/* Left: Queue list */}
        <div className="card" style={{ padding: 0 }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Pending Review</div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{queue.length} deck{queue.length !== 1 ? "s" : ""}</div>
          </div>

          {loading ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)", fontSize: 13 }}>Loading...</div>
          ) : queue.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center" }}>
              <div style={{ fontSize: 24, marginBottom: 8 }}>✓</div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Queue is clear</div>
            </div>
          ) : (
            queue.map((deck) => (
              <div
                key={deck.id}
                onClick={() => selectDeck(deck)}
                style={{
                  padding: "14px 20px",
                  borderBottom: "1px solid var(--border)",
                  cursor: "pointer",
                  background: selectedDeck?.id === deck.id ? "rgba(99,102,241,0.08)" : "transparent",
                  borderLeft: selectedDeck?.id === deck.id ? "3px solid var(--accent)" : "3px solid transparent",
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{deck.title}</div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                  {deck.creator?.displayName || deck.creator?.email || "Unknown"} · {deck.cardCount} cards
                </div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                  Submitted {formatDate(deck.submittedAt)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right: Card review panel */}
        {!selectedDeck ? (
          <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400 }}>
            <div style={{ textAlign: "center", color: "var(--text-secondary)" }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>←</div>
              <div style={{ fontSize: 14 }}>Select a deck from the queue to start reviewing</div>
            </div>
          </div>
        ) : (
          <div>
            {/* Deck header */}
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 17 }}>{selectedDeck.title}</div>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
                    by {selectedDeck.creator?.displayName || selectedDeck.creator?.email} · {selectedDeck.cardCount} cards submitted
                    {selectedDeck.targetCardCount && ` · target: ${selectedDeck.targetCardCount}`}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    onClick={handleApproveDeck}
                    disabled={deckActionLoading || !checklistComplete}
                    style={{ ...btnGreen, ...(!checklistComplete ? { opacity: 0.5, cursor: "not-allowed" } : {}) }}
                    title={!checklistComplete ? "Complete all checklist items first" : ""}
                  >
                    {deckActionLoading ? "..." : "Approve Deck"}
                  </button>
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
                </div>
              </div>

              {/* Card stats + bulk actions */}
              <div style={{ display: "flex", gap: 16, marginTop: 16, flexWrap: "wrap", alignItems: "center" }}>
                <div style={statPill("#22c55e")}>✓ {approvedCount} approved</div>
                <div style={statPill("#ef4444")}>✗ {rejectedCount} rejected</div>
                <div style={statPill("#6366f1")}>◷ {pendingCount} pending</div>
                {pendingCount > 0 && (
                  <button
                    onClick={handleBulkApprove}
                    disabled={!!bulkLoading}
                    style={{ ...btnSmallSecondary, marginLeft: "auto", fontSize: 12 }}
                  >
                    {bulkLoading ? "Approving..." : `Approve All ${pendingCount} Pending`}
                  </button>
                )}
              </div>

              {/* Quick checklist */}
              <div style={{ marginTop: 16, padding: "14px 16px", background: "var(--bg)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Review Checklist
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px" }}>
                  {CHECKLIST_KEYS.map((key) => (
                    <label key={key} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={checklist[key] ?? false}
                        onChange={() => updateChecklist(key, !checklist[key])}
                      />
                      {CHECKLIST_LABELS[key]}
                    </label>
                  ))}
                </div>
                {!checklistComplete && (
                  <div style={{ marginTop: 8, fontSize: 11, color: "var(--yellow)" }}>
                    Complete all checklist items before approving the deck
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 12, color: "var(--red)", fontSize: 13 }}>
                {error}
              </div>
            )}

            {/* Cards */}
            {cardsLoading ? (
              <div className="loading">Loading cards...</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="card"
                    style={{
                      padding: 16,
                      borderLeft: `3px solid ${card.cardStatus === "APPROVED" ? "var(--green)" : card.cardStatus === "REJECTED" ? "var(--red)" : "var(--border)"}`,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ flex: 1 }}>
                        {/* Front */}
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{card.front}</div>
                        {/* Back */}
                        <div style={{ fontSize: 13, color: "var(--text-secondary)", borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                          {card.back}
                        </div>
                        {/* Meta */}
                        <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
                          <span className={`badge ${card.category === "conceptual" ? "badge-purple" : "badge-blue"}`} style={{ fontSize: 10, padding: "2px 7px" }}>
                            {card.category}
                          </span>
                          <span className="badge badge-yellow" style={{ fontSize: 10, padding: "2px 7px" }}>{card.cardType}</span>
                          {card.rejectionTag && (
                            <span style={{ fontSize: 11, color: "var(--red)" }}>
                              Rejected: {card.rejectionTag.replace(/_/g, " ")}
                            </span>
                          )}
                          <button
                            onClick={() => handleCheckDuplicates(card.id, card.front)}
                            disabled={dupLoading === card.id}
                            style={{ ...btnSmallSecondary, fontSize: 11, padding: "2px 8px" }}
                          >
                            {dupLoading === card.id ? "..." : dupResults[card.id] ? "Hide Dupes" : "Check Dupes"}
                          </button>
                          <button
                            onClick={() => handleViewVersions(card.id)}
                            disabled={versionLoading === card.id}
                            style={{ ...btnSmallSecondary, fontSize: 11, padding: "2px 8px" }}
                          >
                            {versionLoading === card.id ? "..." : versionResults[card.id] ? "Hide History" : "History"}
                          </button>
                        </div>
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
                      </div>

                      {/* Actions */}
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, position: "relative", alignItems: "flex-end" }}>
                        {card.cardStatus === "APPROVED" ? (
                          <span style={{ fontSize: 12, color: "var(--green)", fontWeight: 600 }}>✓ Approved</span>
                        ) : card.cardStatus === "REJECTED" ? (
                          <span style={{ fontSize: 12, color: "var(--red)", fontWeight: 600 }}>✗ Rejected</span>
                        ) : null}

                        {actionLoading === card.id ? (
                          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>...</span>
                        ) : (
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              onClick={() => handleCardApprove(card.id)}
                              style={btnSmallGreen}
                            >
                              ✓
                            </button>
                            <div style={{ position: "relative" }}>
                              <button
                                onClick={() => setRejectPopoverFor(rejectPopoverFor === card.id ? null : card.id)}
                                style={btnSmallRed}
                              >
                                ✗
                              </button>
                              {rejectPopoverFor === card.id && (
                                <RejectCardPopover
                                  onReject={(tag) => handleCardReject(card.id, tag)}
                                  onClose={() => setRejectPopoverFor(null)}
                                />
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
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
