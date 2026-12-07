import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, ChevronRight, Flag, GripVertical, Pencil, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import {
  calculateRepeatProbability,
  CARD_TYPE_OPTIONS,
  checkSopGuidelines,
  checkSopGuidelinesDetailed,
  DEFAULT_SOP_SETTINGS,
  DIFFICULTY_TAGS,
  formatPyqSummary,
  getCognitiveTagLabel,
  getChallengeTagLabel,
  getAutoDifficultyLevel,
  getAutoForgetabilityProbability,
  getDifficultyTagLabel,
  getExamRelevanceTagLabels,
  MEMORY_BEHAVIOR_TAGS,
  normalizeCardBuilderConfig,
  normalizeCardCategory,
  normalizeChallengeTag,
  normalizeDifficultyTag,
  normalizeExamRelevanceTags,
  normalizePyqExam,
  normalizePyqMonth,
  type CardCategory,
  type CardType,
  type CardTypeData,
  type ChallengeTag,
  type DifficultyTag,
  type ExamRelevanceTag,
  type MemoryBehaviorTag,
  type PyqExam,
  type PyqMonth,
  type RepeatProbabilityPyqItem,
  type SopSettings,
} from "@flashcards/shared";
import { api, getRole } from "../api";
import { useEducatorWorkspace } from "../context/EducatorWorkspaceContext";
import { parseClozeInput } from "../cloze";
import { FlowchartDiagram } from "../components/FlowchartDiagram";
import { FlowchartEditor, TableEditor } from "../components/RichCardEditors";
import { ChallengeTagDropdown, CognitiveTagDropdown, DifficultyTagDropdown, MemoryBehaviorTagDropdown } from "../components/MemoryBehaviorTagDropdown";
import { ExamRelevanceTagChecklist } from "../components/ExamRelevanceTagChecklist";
import { PyqSelector } from "../components/PyqSelector";
import { RepeatProbabilityPreview } from "../components/RepeatProbabilityPreview";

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

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  IN_REVIEW: "Under Review",
  REJECTED: "Rejected",
  READY_FOR_EDUCATOR: "Ready for Educator",
  SENT_TO_EDUCATOR: "Sent to Educator",
  EDUCATOR_APPROVED: "Educator Approved",
  APPROVED: "Ready for Educator",
  PUBLISHED: "Published",
};

const CARD_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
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
  approvedCardCount?: number;
  targetCardCount?: number;
  deadline?: string;
  submittedAt?: string;
  updatedAt?: string;
  rejectionReason?: string;
  subjectId?: string;
  topicId?: string;
  subtopicId?: string;
  creatorId?: string;
  creator?: { id: string; email: string; displayName?: string };
};

function formatStatusLabel(status: string) {
  return STATUS_LABELS[status] ?? status.replace(/_/g, " ");
}

function formatDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function isOverdue(deadline?: string) {
  if (!deadline) return false;
  return new Date(deadline) < new Date();
}

function truncateSummaryText(text: string, maxLength = 48) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

type CardSummaryItem = { label: string; value: string; fullText?: string };

function getCardSummarySections(card: any): {
  explanationItem: CardSummaryItem | null;
  detailItems: CardSummaryItem[];
  classificationItems: CardSummaryItem[];
} {
  let explanationItem: CardSummaryItem | null = null;
  const detailItems: CardSummaryItem[] = [];
  const classificationItems: CardSummaryItem[] = [];

  if (card.explanation) {
    explanationItem = {
      label: "Explanation",
      value: card.explanation,
      fullText: card.explanation,
    };
  }

  if (card.reference) {
    detailItems.push({
      label: "Reference",
      value: card.reference,
      fullText: card.reference,
    });
  }
  if (card.personalNote) {
    detailItems.push({
      label: "Note",
      value: card.personalNote,
      fullText: card.personalNote,
    });
  }
  if (card.caseStem) {
    detailItems.push({
      label: "Case",
      value: card.caseStem,
      fullText: card.caseStem,
    });
  }
  if (card.cardType === "flowchart" && card.cardData?.flowchart) {
    const stepCount = Array.isArray(card.cardData.flowchart.steps) ? card.cardData.flowchart.steps.length : 0;
    detailItems.push({
      label: "Flowchart",
      value: `${stepCount} step${stepCount === 1 ? "" : "s"}`,
    });
  }
  if (card.cardType === "table" && card.cardData?.table) {
    const rowCount = Array.isArray(card.cardData.table.rows) ? card.cardData.table.rows.length : 0;
    const colCount = Array.isArray(card.cardData.table.columns) ? card.cardData.table.columns.length : 0;
    detailItems.push({
      label: "Table",
      value: `${rowCount}×${colCount}`,
    });
  }
  if (card.imageUrl) {
    detailItems.push({
      label: "Image",
      value: "Attached",
    });
  }

  if (card.category) {
    classificationItems.push({
      label: "Cognitive Tag",
      value: getCognitiveTagLabel(card.category),
    });
  }
  if (card.difficulty !== null && card.difficulty !== undefined) {
    classificationItems.push({
      label: "Difficulty",
      value: `${card.difficulty}/4`,
    });
  }
  if (card.difficultyTag) {
    classificationItems.push({
      label: "Difficulty Tag",
      value: getDifficultyTagLabel(card.difficultyTag),
    });
  }
  if (card.challengeTag) {
    classificationItems.push({
      label: "Challenge Tag",
      value: getChallengeTagLabel(card.challengeTag),
    });
  }
  if (card.forgetabilityProbability !== null && card.forgetabilityProbability !== undefined) {
    classificationItems.push({
      label: "Forgetability",
      value: `${card.forgetabilityProbability}/4`,
    });
  }
  if (card.repeatProbability !== null && card.repeatProbability !== undefined) {
    classificationItems.push({
      label: "Repeat",
      value: `${card.repeatProbability}/4`,
    });
  }
  if (card.memoryBehaviorTag) {
    const tagLabel = MEMORY_BEHAVIOR_TAGS.find((tag) => tag.value === card.memoryBehaviorTag)?.label ?? card.memoryBehaviorTag;
    classificationItems.push({
      label: "Memory",
      value: tagLabel,
    });
  }
  const examLabels = getExamRelevanceTagLabels(card.examRelevanceTags);
  if (examLabels.length > 0) {
    const joined = examLabels.join(", ");
    classificationItems.push({
      label: "Exam Relevance",
      value: truncateSummaryText(joined, 38),
      fullText: joined,
    });
  }
  const pyqSummary = formatPyqSummary(card.isPyq, card.pyqExam, card.pyqOtherExam, card.pyqYear, card.pyqMonth);
  if (pyqSummary) {
    classificationItems.push({
      label: "PYT",
      value: pyqSummary,
    });
  }
  if (Array.isArray(card.tags) && card.tags.length > 0) {
    const tagNames = card.tags.map((tag: { name: string }) => tag.name).join(", ");
    classificationItems.push({
      label: "Tags",
      value: truncateSummaryText(tagNames, 36),
      fullText: tagNames,
    });
  }

  return { explanationItem, detailItems, classificationItems };
}

function renderCardSummaryItems(items: CardSummaryItem[], className: string, adaptive = false) {
  if (items.length === 0) return null;
  return (
    <div className={className}>
      {items.map((item) => (
        <span
          key={item.label}
          className={`pipeline-card-summary-item${adaptive ? " is-adaptive" : ""}`}
          title={item.fullText ? `${item.label}: ${item.fullText}` : `${item.label}: ${item.value}`}
        >
          <span className="pipeline-card-summary-key">{item.label}:</span> {item.value}
        </span>
      ))}
    </div>
  );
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
      <div style={modal} role="dialog" aria-modal="true" aria-label={`Reject ${deck.title}`}>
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

type CardRejectModalProps = {
  cardLabel: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: (tag: string, note: string) => void;
};

function CardRejectModal({ cardLabel, saving, onClose, onConfirm }: CardRejectModalProps) {
  const [tag, setTag] = useState("");
  const [note, setNote] = useState("");

  return (
    <div style={overlay}>
      <div style={modal} role="dialog" aria-modal="true" aria-label={`Reject ${cardLabel}`}>
        <h3 style={{ marginBottom: 12, fontSize: 16 }}>Reject {cardLabel}</h3>
        <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Reason</label>
        <select value={tag} onChange={(event) => setTag(event.target.value)} className="create-card-input">
          <option value="">Select a reason...</option>
          {REJECTION_TAGS.map((reason) => (
            <option key={reason} value={reason}>{reason.replace(/_/g, " ")}</option>
          ))}
        </select>
        <label style={{ display: "block", fontSize: 13, margin: "14px 0 6px" }}>Note (optional)</label>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={4}
          placeholder="Explain what needs to be corrected..."
          className="create-card-input create-card-textarea"
        />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
          <button onClick={onClose} style={btnSecondary}>Cancel</button>
          <button
            onClick={() => onConfirm(tag, note.trim())}
            disabled={!tag || saving}
            style={!tag || saving ? { ...btnDanger, opacity: 0.4, cursor: "not-allowed" } : btnDanger}
          >
            {saving ? "Rejecting..." : "Reject Card"}
          </button>
        </div>
      </div>
    </div>
  );
}

type CreateDeckModalProps = {
  creators: any[];
  educatorTrackId?: string;
  ssSubject?: string;
  onClose: () => void;
  onCreated: () => void;
};

function CreateDeckModal({ creators, educatorTrackId, ssSubject, onClose, onCreated }: CreateDeckModalProps) {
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
        educatorTrackId: educatorTrackId || undefined,
        ssSubject: ssSubject || undefined,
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
      <div style={{ ...modal, width: 480 }} role="dialog" aria-modal="true" aria-label="Create New Deck">
        <h3 style={{ marginBottom: 20, fontSize: 16 }}>Create New Deck</h3>
        <div className="form-group">
          <label>Deck Title *</label>
          <input className="create-card-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Cardiology Basics" />
        </div>
        <div className="form-group">
          <label>Description</label>
          <input className="create-card-input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </div>
        <div className="form-group">
          <label>Assign to Creator</label>
          <select
            value={creatorId}
            onChange={(e) => setCreatorId(e.target.value)}
            className="create-card-input"
          >
            <option value="">— Unassigned —</option>
            {creators.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName || c.email}
              </option>
            ))}
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div className="form-group">
            <label>Subject</label>
            <select
              value={subjectId}
              onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); setSubtopicId(""); }}
              className="create-card-input"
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
              className="create-card-input"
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
              className="create-card-input"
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
              className="create-card-input"
              value={targetCardCount}
              onChange={(e) => setTargetCardCount(e.target.value)}
              placeholder="e.g. 50"
            />
          </div>
          <div className="form-group">
            <label>Deadline</label>
            <input type="date" className="create-card-input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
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
  const [pipelineSummary, setPipelineSummary] = useState<{
    totalDecks: number;
    totalCards: number;
    avgCompletion: number;
    overdueDecks: number;
    pendingReview: number;
    approvedPct: number;
  } | null>(null);
  const [overdueStatDecks, setOverdueStatDecks] = useState<Array<{
    id: string;
    title: string;
    daysUntilDeadline: number | null;
  }>>([]);
  const [creators, setCreators] = useState<any[]>([]);
  const [taxonomy, setTaxonomy] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [creatorFilter, setCreatorFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"updated" | "deadline" | "title" | "cards" | "approval" | "needs-approval">("updated");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [rejectTarget, setRejectTarget] = useState<Deck | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [actionError, setActionError] = useState("");
  const [renaming, setRenaming] = useState<Deck | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [selectedDeck, setSelectedDeck] = useState<Deck | null>(null);
  const [detailCards, setDetailCards] = useState<any[]>([]);
  const [crossDeckPyqCards, setCrossDeckPyqCards] = useState<RepeatProbabilityPyqItem[]>([]);
  const [detailCardFilter, setDetailCardFilter] = useState<"ALL" | "DRAFT" | "APPROVED" | "REJECTED">("ALL");
  const [detailLoading, setDetailLoading] = useState(false);
  const [cardActionId, setCardActionId] = useState<string | null>(null);
  const [reorderingCards, setReorderingCards] = useState(false);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const draggingCardIdRef = useRef<string | null>(null);
  const [cardRejectTarget, setCardRejectTarget] = useState<any | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [sopSettings, setSopSettings] = useState<SopSettings>(DEFAULT_SOP_SETTINGS);
  const builderConfig = normalizeCardBuilderConfig(sopSettings.builderConfig);
  const [editCardType, setEditCardType] = useState<CardType>("basic");
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [editExplanation, setEditExplanation] = useState("");
  const [editReference, setEditReference] = useState("");
  const [editMemoryBehaviorTag, setEditMemoryBehaviorTag] = useState<MemoryBehaviorTag | "">("");
  const [editExamRelevanceTags, setEditExamRelevanceTags] = useState<string[]>([]);
  const [editIsPyq, setEditIsPyq] = useState(false);
  const [editPyqExam, setEditPyqExam] = useState<PyqExam | "">("");
  const [editPyqOtherExam, setEditPyqOtherExam] = useState("");
  const [editPyqMonth, setEditPyqMonth] = useState<PyqMonth | "">("");
  const [editPyqYear, setEditPyqYear] = useState("");
  const [editPersonalNote, setEditPersonalNote] = useState("");
  const [editCategory, setEditCategory] = useState<CardCategory>("factual");
  const [editDifficulty, setEditDifficulty] = useState("2");
  const [editDifficultyTag, setEditDifficultyTag] = useState<DifficultyTag | "">("");
  const [editChallengeTag, setEditChallengeTag] = useState<ChallengeTag | "">("");
  const [editForgetabilityProbability, setEditForgetabilityProbability] = useState("3");
  const [editCaseStem, setEditCaseStem] = useState("");
  const [editCardData, setEditCardData] = useState<CardTypeData>({});
  const [editImageFile, setEditImageFile] = useState<File | null>(null);

  const role = getRole();
  const isReviewer = role === "ADMIN" || role === "CONTENT_LEAD";
  const location = useLocation();
  const navigate = useNavigate();
  const { activeTrackId, activeSsSubject } = useEducatorWorkspace();
  const [flagPopoverFor, setFlagPopoverFor] = useState<string | null>(null);
  const [flagDraftNote, setFlagDraftNote] = useState("");
  const resetAt = (location.state as { resetAt?: number } | null)?.resetAt;

  useEffect(() => {
    if (!resetAt) return;
    setSelectedDeck(null);
    setEditingCardId(null);
    setActionError("");
    setRejectTarget(null);
    setCardRejectTarget(null);
    setShowCreate(false);
    setRenaming(null);
  }, [resetAt]);

  async function loadData() {
    setLoading(true);
    try {
      const [d, c, t, stats] = await Promise.all([
        api.contentDecks({
          educatorTrackId: activeTrackId || undefined,
          ssSubject: activeSsSubject || undefined,
        }),
        api.creators().catch(() => []),
        api.getTaxonomy(activeTrackId || undefined).catch(() => []),
        api.contentStats().catch(() => null),
      ]);
      setDecks(d);
      setCreators(c);
      setTaxonomy(t);
      setPipelineSummary(stats?.summary ?? null);
      setOverdueStatDecks(Array.isArray(stats?.decks) ? stats.decks.filter((item: any) => item.isOverdue) : []);
    } catch {
      setDecks([]);
      setPipelineSummary(null);
      setOverdueStatDecks([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    api.sopSettings()
      .then(setSopSettings)
      .catch((e: any) => setActionError(`Could not load content setup: ${e.message}`));
  }, [activeTrackId, activeSsSubject]);

  async function handleAction(deckId: string, action: "approve" | "send-to-educator" | "educator-approve" | "publish" | "submit" | "start-review") {
    setActionError("");
    try {
      let result: any;
      if (action === "approve") result = await api.approveDeck(deckId);
      else if (action === "send-to-educator") result = await api.sendDeckToEducator(deckId);
      else if (action === "educator-approve") result = await api.educatorApproveDeck(deckId);
      else if (action === "publish") result = await api.publishDeck(deckId);
      else if (action === "submit") result = await api.submitDeck(deckId);
      else result = await api.startReview(deckId);

      const nextStatus = result?.status;
      if (nextStatus) {
        setDecks((current) => current.map((deck) => deck.id === deckId ? { ...deck, status: nextStatus } : deck));
        setSelectedDeck((current) => current?.id === deckId ? { ...current, status: nextStatus } : current);
      }

      await loadData();
      if (selectedDeck?.id === deckId) {
        setDetailCards(await api.contentDeckCards(deckId));
      }
    } catch (e: any) {
      setActionError(e.message);
    }
  }

  async function openDeck(deck: Deck) {
    setSelectedDeck(deck);
    setDetailCardFilter("ALL");
    setEditingCardId(null);
    draggingCardIdRef.current = null;
    setDraggingCardId(null);
    setDragOverCardId(null);
    setCardRejectTarget(null);
    setDetailLoading(true);
    setActionError("");
    try {
      const [cards, authoringContext] = await Promise.all([
        api.contentDeckCards(deck.id),
        api.contentDeckAuthoringContext(deck.id).catch(() => null),
      ]);
      setDetailCards(cards);
      setCrossDeckPyqCards(authoringContext?.crossDeckPyqCards ?? []);
    } catch (e: any) {
      setActionError(e.message);
      setDetailCards([]);
    } finally {
      setDetailLoading(false);
    }
  }

  function startEditingCard(card: any) {
    const type = card.cardType as CardType;
    setEditingCardId(card.id);
    setEditCardType(type);
    setEditFront(
      type === "cloze"
        ? (card.clozeText ?? card.front)
          .replace(/\{\{blank\}\}/g, `[${card.back}]`)
          .replace(/\[\.\.\.\]/g, `[${card.back}]`)
        : card.front
    );
    setEditBack(card.back);
    setEditExplanation(card.explanation ?? "");
    setEditReference(card.reference ?? "");
    setEditMemoryBehaviorTag(card.memoryBehaviorTag ?? "");
    setEditExamRelevanceTags(normalizeExamRelevanceTags(card.examRelevanceTags, builderConfig));
    setEditIsPyq(Boolean(card.isPyq));
    setEditPyqExam(normalizePyqExam(card.pyqExam));
    setEditPyqOtherExam(card.pyqOtherExam ?? "");
    setEditPyqMonth(normalizePyqMonth(card.pyqMonth));
    setEditPyqYear(card.pyqYear ? String(card.pyqYear) : "");
    setEditPersonalNote(card.personalNote ?? "");
    const normalizedCategory = normalizeCardCategory(card.category);
    setEditCategory(normalizedCategory);
    setEditDifficulty(String(card.difficulty ?? getAutoDifficultyLevel(card.difficultyTag, card.challengeTag)));
    setEditDifficultyTag(normalizeDifficultyTag(card.difficultyTag));
    setEditChallengeTag(normalizeChallengeTag(card.challengeTag));
    setEditForgetabilityProbability(String(card.forgetabilityProbability ?? getAutoForgetabilityProbability(normalizedCategory, card.memoryBehaviorTag)));
    setEditCaseStem(card.caseStem ?? "");
    setEditCardData((card.cardData ?? {}) as CardTypeData);
    setEditImageFile(null);
    setActionError("");
  }

  function changeEditedCardType(type: CardType) {
    setEditCardType(type);
    setEditCaseStem("");
    setEditCardData({});
    setEditImageFile(null);
  }

  async function refreshSelectedDeck(deckId: string) {
    try {
      const cards = await api.contentDeckCards(deckId);
      setDetailCards(cards);
      const approvedCount = cards.filter((c: any) => c.cardStatus === "APPROVED").length;
      setDecks((current) => current.map((deck) =>
        deck.id === deckId ? { ...deck, cardCount: cards.length, approvedCardCount: approvedCount } : deck
      ));
      setSelectedDeck((current) =>
        current?.id === deckId ? { ...current, cardCount: cards.length, approvedCardCount: approvedCount } : current
      );
    } catch {
      setDetailCards([]);
    }
  }

  async function saveCardOrder(reordered: any[], previousOrder: any[]) {
    if (!selectedDeck) return;
    setReorderingCards(true);
    setDetailCards(reordered);
    setActionError("");
    try {
      await api.reorderContentCards(selectedDeck.id, reordered.map((card) => card.id));
    } catch (e: any) {
      setDetailCards(previousOrder);
      setActionError(e.message);
    } finally {
      setReorderingCards(false);
    }
  }

  async function handleDelete(deck: Deck) {
    if (!window.confirm(`Delete "${deck.title}" permanently? This removes all cards in the deck.`)) return;
    setActionError("");
    try {
      await api.deleteContentDeck(deck.id);
      if (selectedDeck?.id === deck.id) setSelectedDeck(null);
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
      if (selectedDeck?.id === deckId) {
        setSelectedDeck((prev) => prev ? { ...prev, status: "REJECTED", rejectionReason: reason } : prev);
      }
    } catch (e: any) {
      setActionError(e.message);
    }
  }

  async function handleCardApprove(cardId: string) {
    if (!selectedDeck) return;
    setCardActionId(cardId);
    setActionError("");
    try {
      await api.approveCard(cardId);
      await refreshSelectedDeck(selectedDeck.id);
    } catch (e: any) {
      setActionError(e.message);
    } finally {
      setCardActionId(null);
    }
  }

  async function handleCardReject(cardId: string, tag: string, note: string) {
    if (!selectedDeck) return;
    setCardActionId(cardId);
    setActionError("");
    try {
      await api.rejectCard(cardId, tag, note || undefined);
      setCardRejectTarget(null);
      await refreshSelectedDeck(selectedDeck.id);
    } catch (e: any) {
      setActionError(e.message);
    } finally {
      setCardActionId(null);
    }
  }

  async function handleCardSave(card: any) {
    if (!selectedDeck) return;
    const type = editCardType;
    if (["basic", "image"].includes(type) && (!editFront.trim() || !editBack.trim())) {
      setActionError("Question and answer are required.");
      return;
    }
    if (type === "case_stem" && (!editCaseStem.trim() || !editBack.trim())) {
      setActionError("Case stem and answer are required.");
      return;
    }
    if (type === "image" && (card.cardType !== "image" || !card.imageUrl) && !editImageFile) {
      setActionError("Choose an image for this card.");
      return;
    }
    if (type === "flowchart" && (
      !editCardData.flowchart?.nodes.length
      || editCardData.flowchart.nodes.some((node) => !node.label.trim())
      || editCardData.flowchart.edges.some((edge) => edge.fromNodeId === edge.toNodeId)
    )) {
      setActionError("Add a label to every flowchart node and connect different nodes.");
      return;
    }
    if (type === "table" && !editCardData.table?.rows.some((row) => row.some((cell) => cell.trim()))) {
      setActionError("Add content to at least one table cell.");
      return;
    }

    const parsedCloze = type === "cloze" ? parseClozeInput(editFront.trim()) : null;
    if (typeof parsedCloze === "string") {
      setActionError(parsedCloze);
      return;
    }
    const clozeText = parsedCloze?.clozeText;
    const answer = parsedCloze?.answer ?? editBack.trim();
    const shouldCheckSop = ["basic", "cloze", "image"].includes(type)
      || (editFront.trim().length > 0 && editBack.trim().length > 0);
    const sopViolations = shouldCheckSop
      ? checkSopGuidelines(editFront.trim(), answer, editExplanation.trim(), sopSettings)
      : [];
    if (sopViolations.length > 0) {
      setActionError(`Fix the following issues before saving: ${sopViolations.join(" ")}`);
      return;
    }
    const updatedCardData: CardTypeData | undefined = type === "flowchart"
      ? editCardData.flowchart ? { flowchart: editCardData.flowchart } : undefined
      : type === "table"
        ? editCardData.table ? { table: editCardData.table } : undefined
        : type === "image" && editCardData.image?.occlusions?.length
          ? { image: { occlusions: editCardData.image.occlusions } }
          : undefined;

    setCardActionId(card.id);
    setActionError("");
    try {
      await api.updateContentCard(card.id, {
        cardType: type,
        front: editFront.trim(),
        clozeText: type === "cloze" ? clozeText : null,
        back: answer,
        explanation: editExplanation.trim() || null,
        reference: editReference.trim() || null,
        memoryBehaviorTag: editMemoryBehaviorTag || null,
        examRelevanceTags: editExamRelevanceTags,
        personalNote: editPersonalNote.trim() || null,
        category: editCategory,
        difficulty: Number(editDifficulty),
        difficultyTag: editDifficultyTag || null,
        challengeTag: editChallengeTag || null,
        forgetabilityProbability: Number(editForgetabilityProbability),
        isPyq: editIsPyq,
        pyqExam: editIsPyq ? (editPyqExam || null) : null,
        pyqOtherExam: editIsPyq && editPyqExam === "OTHER" ? (editPyqOtherExam.trim() || null) : null,
        pyqMonth: editIsPyq && editPyqExam === "INICET" ? (editPyqMonth || null) : null,
        pyqYear: editIsPyq && editPyqYear.trim() ? Number(editPyqYear) : null,
        caseStem: type === "case_stem" ? editCaseStem.trim() : null,
        cardData: updatedCardData ?? null,
      });
      if (editImageFile && type === "image") {
        try {
          await api.uploadContentCardImage(card.id, editImageFile);
        } catch (e: any) {
          await refreshSelectedDeck(selectedDeck.id);
          throw new Error(`Card details were saved, but its image could not be uploaded: ${e.message}`);
        }
      }
      await refreshSelectedDeck(selectedDeck.id);
      setEditingCardId(null);
    } catch (e: any) {
      setActionError(e.message);
    } finally {
      setCardActionId(null);
    }
  }

  async function handleRename() {
    if (!renaming || !renameTitle.trim()) return;
    setActionError("");
    try {
      await api.renameContentDeck(renaming.id, renameTitle.trim(), renaming.description);
      setRenaming(null);
      await loadData();
    } catch (e: any) {
      setActionError(e.message);
    }
  }

  const creatorOptions = Array.from(
    new Map(
      decks
        .filter((d) => d.creator)
        .map((d) => [d.creator!.id, d.creator!])
    ).values()
  );

  const searchQuery = search.trim().toLowerCase();
  const filtered = decks
    .filter((deck) => {
      const matchesStatus = statusFilter === "ALL"
        || (statusFilter === "OVERDUE"
          ? isOverdue(deck.deadline) && deck.status !== "PUBLISHED"
          : deck.status === statusFilter);
      const matchesSubject = subjectFilter === "ALL" || deck.subjectId === subjectFilter;
      const matchesCreator = creatorFilter === "ALL" || deck.creator?.id === creatorFilter;
      const matchesSearch = !searchQuery
        || deck.title.toLowerCase().includes(searchQuery)
        || (deck.creator?.email ?? "").toLowerCase().includes(searchQuery)
        || (deck.creator?.displayName ?? "").toLowerCase().includes(searchQuery);
      return matchesStatus && matchesSubject && matchesCreator && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "cards") return b.cardCount - a.cardCount;
      if (sortBy === "approval" || sortBy === "needs-approval") {
        const pctA = a.cardCount > 0 ? (a.approvedCardCount ?? 0) / a.cardCount : -1;
        const pctB = b.cardCount > 0 ? (b.approvedCardCount ?? 0) / b.cardCount : -1;
        return sortBy === "approval" ? pctB - pctA : pctA - pctB;
      }
      if (sortBy === "deadline") {
        if (!a.deadline && !b.deadline) return 0;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      return new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime();
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const counts = STATUS_ORDER.reduce((acc, s) => {
    acc[s] = decks.filter((d) => d.status === s).length;
    return acc;
  }, {} as Record<string, number>);
  const overdueCount = decks.filter((d) => isOverdue(d.deadline) && d.status !== "PUBLISHED").length;

  const detailCardCounts = {
    ALL: detailCards.length,
    DRAFT: detailCards.filter((c) => c.cardStatus !== "APPROVED" && c.cardStatus !== "REJECTED").length,
    APPROVED: detailCards.filter((c) => c.cardStatus === "APPROVED").length,
    REJECTED: detailCards.filter((c) => c.cardStatus === "REJECTED").length,
  };

  const filteredDetailCards = detailCards.filter((card) => {
    if (detailCardFilter === "ALL") return true;
    if (detailCardFilter === "APPROVED") return card.cardStatus === "APPROVED";
    if (detailCardFilter === "REJECTED") return card.cardStatus === "REJECTED";
    return card.cardStatus !== "APPROVED" && card.cardStatus !== "REJECTED";
  });

  function isDeckReadyToApprove(deck: Deck, liveTotal?: number, liveApproved?: number) {
    const total = liveTotal ?? deck.cardCount;
    const approved = liveApproved ?? deck.approvedCardCount ?? 0;
    return total > 0 && approved === total;
  }

  function renderDeckActionButtons(deck: Deck, liveTotal?: number, liveApproved?: number) {
    const canApprove = isDeckReadyToApprove(deck, liveTotal, liveApproved);
    const total = liveTotal ?? deck.cardCount;
    const approved = liveApproved ?? deck.approvedCardCount ?? 0;
    const approveTitle = total === 0
      ? "Add and approve at least one card before approving this deck"
      : canApprove
        ? "Approve deck"
        : `Approve all cards first (${approved}/${total} approved)`;

    return (
      <>
        {deck.status === "SUBMITTED" && (
          <button onClick={() => handleAction(deck.id, "start-review")} className="pipeline-action-btn is-purple">
            Start Review
          </button>
        )}
        {(deck.status === "UNDER_REVIEW" || deck.status === "IN_REVIEW") && (
          <>
            <button
              onClick={() => handleAction(deck.id, "approve")}
              disabled={!canApprove}
              title={approveTitle}
              className="pipeline-action-btn is-green"
            >
              Approve for Educator
            </button>
            <button onClick={() => setRejectTarget(deck)} className="pipeline-action-btn is-red">
              Reject Deck
            </button>
          </>
        )}
        {(deck.status === "READY_FOR_EDUCATOR" || deck.status === "APPROVED") && (
          <button onClick={() => handleAction(deck.id, "send-to-educator")} className="pipeline-action-btn is-blue">
            Send to Educator
          </button>
        )}
        {deck.status === "SENT_TO_EDUCATOR" && (
          <button onClick={() => handleAction(deck.id, "educator-approve")} className="pipeline-action-btn is-green">
            Educator Approve
          </button>
        )}
        {deck.status === "EDUCATOR_APPROVED" && (
          <button onClick={() => handleAction(deck.id, "publish")} className="pipeline-action-btn is-purple">
            Publish
          </button>
        )}
        {(deck.status === "DRAFT" || deck.status === "REJECTED") && (
          <button onClick={() => handleAction(deck.id, "submit")} className="pipeline-action-btn is-blue">
            Submit
          </button>
        )}
        {deck.status === "PUBLISHED" && (
          <span className="pipeline-live-tag">Live</span>
        )}
      </>
    );
  }

  return (
    <div>
      <div style={{ display: selectedDeck ? "none" : undefined }}>
        <div className="page-header pipeline-header">
          <h1>Deck Pipeline</h1>
          {isReviewer && (
            <button type="button" className="pipeline-create-btn" onClick={() => setShowCreate(true)}>
              <Plus size={16} aria-hidden="true" />
              New Deck
            </button>
          )}
        </div>

        {pipelineSummary && (
          <div className="pipeline-stats-strip">
            <div className="card pipeline-stat-card">
              <div className="pipeline-stat-label">Total Decks</div>
              <div className="pipeline-stat-value">{pipelineSummary.totalDecks}</div>
            </div>
            <div className="card pipeline-stat-card">
              <div className="pipeline-stat-label">Total Cards</div>
              <div className="pipeline-stat-value">{pipelineSummary.totalCards}</div>
            </div>
            <div className="card pipeline-stat-card">
              <div className="pipeline-stat-label">Avg Completion</div>
              <div className="pipeline-stat-value">{pipelineSummary.avgCompletion}%</div>
            </div>
            <div className="card pipeline-stat-card">
              <div className="pipeline-stat-label">Approved</div>
              <div className="pipeline-stat-value is-green">{pipelineSummary.approvedPct}%</div>
            </div>
            <div className="card pipeline-stat-card">
              <div className="pipeline-stat-label">Pending Review</div>
              <div className="pipeline-stat-value is-accent">{pipelineSummary.pendingReview}</div>
            </div>
            <div className="card pipeline-stat-card">
              <div className="pipeline-stat-label">Overdue</div>
              <div className={`pipeline-stat-value${pipelineSummary.overdueDecks > 0 ? " is-red" : ""}`}>
                {pipelineSummary.overdueDecks}
              </div>
            </div>
          </div>
        )}

        {overdueStatDecks.length > 0 && (
          <div className="card pipeline-overdue-banner">
            <div className="pipeline-overdue-title">Overdue Decks ({overdueStatDecks.length})</div>
            <div className="pipeline-overdue-list">
              {overdueStatDecks.map((item) => {
                const matchedDeck = decks.find((deck) => deck.id === item.id);
                const overdueDays = Math.abs(item.daysUntilDeadline ?? 0);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="pipeline-overdue-pill"
                    disabled={!matchedDeck}
                    onClick={() => matchedDeck && openDeck(matchedDeck)}
                  >
                    <span>{item.title}</span>
                    <span className="pipeline-overdue-days">{overdueDays}d overdue</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="card pipeline-filter-card">
          <div className="pipeline-filter-grid">
            <div className="form-group">
              <div className="pipeline-search-wrap">
                <Search size={15} className="pipeline-search-icon" aria-hidden="true" />
                <input
                  id="pipeline-search"
                  aria-label="Search decks or creators"
                  className="create-card-input pipeline-search-input"
                  placeholder="Search decks or creators..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                />
              </div>
            </div>

            <div className="form-group">
              <select
                id="pipeline-subject-filter"
                aria-label="Filter by subject"
                className="create-card-input"
                value={subjectFilter}
                onChange={(e) => { setSubjectFilter(e.target.value); setPage(1); }}
              >
                <option value="ALL">All subjects</option>
                {taxonomy.map((subject: any) => (
                  <option key={subject.id} value={subject.id}>{subject.name}</option>
                ))}
              </select>
            </div>

            {isReviewer && (
              <div className="form-group">
                <select
                  id="pipeline-creator-filter"
                  aria-label="Filter by creator"
                  className="create-card-input"
                  value={creatorFilter}
                  onChange={(e) => { setCreatorFilter(e.target.value); setPage(1); }}
                >
                  <option value="ALL">All creators</option>
                  {creatorOptions.map((c) => (
                    <option key={c.id} value={c.id}>{c.displayName || c.email}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <select
                id="pipeline-sort"
                aria-label="Arrange decks by"
                className="create-card-input"
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value as any); setPage(1); }}
              >
                <option value="updated">Sort: Recently updated</option>
                <option value="deadline">Sort: Deadline (soonest)</option>
                <option value="title">Sort: Title (A–Z)</option>
                <option value="cards">Sort: Most cards</option>
                <option value="approval">Sort: Most approved</option>
                <option value="needs-approval">Sort: Needs approval</option>
              </select>
            </div>
          </div>

          <div className="pipeline-chips" role="tablist" aria-label="Filter decks by status">
            <button
              type="button"
              className={`pipeline-chip${statusFilter === "ALL" ? " is-active" : ""}`}
              onClick={() => { setStatusFilter("ALL"); setPage(1); }}
            >
              All <span>{decks.length}</span>
            </button>
            {STATUS_ORDER.map((s) => (
              <button
                key={s}
                type="button"
                className={`pipeline-chip${statusFilter === s ? " is-active" : ""}`}
                onClick={() => { setStatusFilter(s); setPage(1); }}
              >
                {formatStatusLabel(s)} <span>{counts[s] ?? 0}</span>
              </button>
            ))}
            <button
              type="button"
              className={`pipeline-chip${statusFilter === "OVERDUE" ? " is-active" : ""}`}
              onClick={() => { setStatusFilter("OVERDUE"); setPage(1); }}
            >
              Overdue <span>{overdueCount}</span>
            </button>
          </div>
        </div>

        {actionError && (
          <div className="pipeline-error-banner">
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="loading">Loading decks...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No decks found</h3>
            <p>Create a deck or adjust your search and status filters above</p>
          </div>
        ) : (
          <>
            <div className="card" style={{ padding: 0 }}>
              <div className="table-wrapper">
                <table className="pipeline-table">
                  <colgroup>
                    <col style={{ width: "21%" }} />
                    <col style={{ width: "12%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "17%" }} />
                    <col style={{ width: "12%" }} />
                    <col style={{ width: "29%" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Deck</th>
                      <th>Creator</th>
                      <th>Progress</th>
                      <th>Timeline</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map((deck) => {
                      const creatorLabel = deck.creator?.displayName || deck.creator?.email || "Unassigned";
                      const overdue = isOverdue(deck.deadline) && deck.status !== "PUBLISHED";

                      return (
                        <tr key={deck.id}>
                          <td className="pipeline-deck-cell">
                            <button
                              type="button"
                              onClick={() => openDeck(deck)}
                              className="pipeline-deck-link"
                              title="Open deck cards and review details"
                            >
                              <span>{deck.title}</span>
                              <ChevronRight size={14} className="pipeline-deck-chevron" aria-hidden="true" />
                            </button>
                            {deck.rejectionReason ? (
                              <div className="pipeline-deck-note is-danger">
                                Rejected: {deck.rejectionReason.replace(/_/g, " ")}
                              </div>
                            ) : deck.description ? (
                              <div className="pipeline-deck-note">{deck.description}</div>
                            ) : null}
                          </td>
                          <td>
                            <span className="pipeline-creator" title={deck.creator?.email || creatorLabel}>
                              {creatorLabel}
                            </span>
                          </td>
                          <td>
                            <div className="pipeline-progress">
                              <span className="pipeline-progress-text">
                                {deck.targetCardCount ? `${deck.cardCount} / ${deck.targetCardCount}` : `${deck.cardCount} cards`}
                              </span>
                              <span
                                className={`pipeline-approved-text${
                                  deck.cardCount > 0 && (deck.approvedCardCount ?? 0) === deck.cardCount
                                    ? " is-complete"
                                    : (deck.approvedCardCount ?? 0) > 0
                                      ? " is-partial"
                                      : ""
                                }`}
                              >
                                {deck.approvedCardCount ?? 0} approved
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="pipeline-timeline">
                              <span className={`pipeline-timeline-due${overdue ? " is-overdue" : ""}`}>
                                Due: {formatDate(deck.deadline)}
                              </span>
                              <span className="pipeline-timeline-sub">
                                Submitted on: {formatDate(deck.submittedAt)}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={`badge pipeline-status-badge ${STATUS_COLORS[deck.status] ?? "badge-yellow"}`}>
                              {formatStatusLabel(deck.status)}
                            </span>
                          </td>
                          <td>
                            <div className="pipeline-row-actions">
                              {renderDeckActionButtons(deck)}
                              {role === "ADMIN" && (
                                <>
                                  <button
                                    onClick={() => { setRenaming(deck); setRenameTitle(deck.title); }}
                                    type="button"
                                    aria-label={`Rename ${deck.title}`}
                                    title="Rename deck"
                                    className="pipeline-icon-btn"
                                  >
                                    <Pencil size={14} aria-hidden="true" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(deck)}
                                    type="button"
                                    aria-label={`Delete ${deck.title}`}
                                    title="Delete deck"
                                    className="pipeline-icon-btn is-danger"
                                  >
                                    <Trash2 size={14} aria-hidden="true" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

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
      </div>

      {selectedDeck && (() => {
        const selectedSubject = taxonomy.find((s: any) => s.id === selectedDeck.subjectId);
        const selectedTopic = selectedSubject?.topics?.find((t: any) => t.id === selectedDeck.topicId);
        const selectedSubtopic = selectedTopic?.subtopics?.find((st: any) => st.id === selectedDeck.subtopicId);
        return (
        <div>
          <div className="pipeline-detail-header card">
            <div className="pipeline-detail-main">
              <div className="pipeline-detail-left">
                <div className="pipeline-detail-title-row">
                  <button
                    type="button"
                    onClick={() => setSelectedDeck(null)}
                    className="pipeline-back-btn"
                    aria-label="Back to Deck Pipeline"
                    title="Back to Deck Pipeline"
                  >
                    ←
                  </button>
                  <h2>{selectedDeck.title}</h2>
                </div>

                <div className="pipeline-detail-taxonomy">
                  <span>Subject: <strong>{selectedSubject?.name ?? "—"}</strong></span>
                  <span className="pipeline-detail-taxonomy-arrow" aria-hidden="true">→</span>
                  <span>Topic: <strong>{selectedTopic?.name ?? "—"}</strong></span>
                  <span className="pipeline-detail-taxonomy-arrow" aria-hidden="true">→</span>
                  <span>Subtopic: <strong>{selectedSubtopic?.name ?? "—"}</strong></span>
                </div>

                {selectedDeck.rejectionReason && (
                  <div className="pipeline-error-banner" style={{ marginTop: 12, marginBottom: 0 }}>
                    Deck rejected: {selectedDeck.rejectionReason.replace(/_/g, " ")}
                  </div>
                )}

                {!detailLoading && detailCards.length > 0 && (
                  <div className="pipeline-detail-filters">
                    <div className="pipeline-chips">
                      <button
                        type="button"
                        className={`pipeline-chip${detailCardFilter === "ALL" ? " is-active" : ""}`}
                        onClick={() => setDetailCardFilter("ALL")}
                      >
                        All Cards <span>{detailCardCounts.ALL}</span>
                      </button>
                      <button
                        type="button"
                        className={`pipeline-chip${detailCardFilter === "DRAFT" ? " is-active" : ""}`}
                        onClick={() => setDetailCardFilter("DRAFT")}
                      >
                        Pending <span>{detailCardCounts.DRAFT}</span>
                      </button>
                      <button
                        type="button"
                        className={`pipeline-chip${detailCardFilter === "APPROVED" ? " is-active" : ""}`}
                        onClick={() => setDetailCardFilter("APPROVED")}
                      >
                        Approved <span>{detailCardCounts.APPROVED}</span>
                      </button>
                      <button
                        type="button"
                        className={`pipeline-chip${detailCardFilter === "REJECTED" ? " is-active" : ""}`}
                        onClick={() => setDetailCardFilter("REJECTED")}
                      >
                        Rejected <span>{detailCardCounts.REJECTED}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="pipeline-detail-right">
                <div className="pipeline-detail-actions">
                  <span className={`badge pipeline-status-badge ${STATUS_COLORS[selectedDeck.status] ?? "badge-yellow"}`}>
                    {formatStatusLabel(selectedDeck.status)}
                  </span>
                  {renderDeckActionButtons(
                    selectedDeck,
                    detailLoading ? undefined : detailCardCounts.ALL,
                    detailLoading ? undefined : detailCardCounts.APPROVED,
                  )}
                </div>

                <div className="pipeline-detail-meta">
                  <span className="pipeline-detail-creator" title="Creator">
                    <UserRound size={14} aria-hidden="true" />
                    <strong>{selectedDeck.creator?.displayName || selectedDeck.creator?.email || "Unassigned"}</strong>
                  </span>
                  <div className="pipeline-detail-meta-row">
                    <span>
                      Cards: <strong>{selectedDeck.cardCount}{selectedDeck.targetCardCount ? ` / ${selectedDeck.targetCardCount}` : ""}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Approved: <strong>{detailLoading ? (selectedDeck.approvedCardCount ?? 0) : detailCardCounts.APPROVED}</strong>
                    </span>
                  </div>
                  <div className="pipeline-detail-meta-row">
                    <span className={isOverdue(selectedDeck.deadline) && selectedDeck.status !== "PUBLISHED" ? "is-overdue" : undefined}>
                      Due: <strong>{formatDate(selectedDeck.deadline)}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Submitted on: <strong>{formatDate(selectedDeck.submittedAt)}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {actionError && (
            <div className="pipeline-error-banner">
              {actionError}
            </div>
          )}

          {detailLoading ? (
            <div className="loading">Loading cards...</div>
          ) : detailCards.length === 0 ? (
            <div className="empty-state"><h3>No cards yet</h3><p>Add cards before submitting this deck.</p></div>
          ) : filteredDetailCards.length === 0 ? (
            <div className="empty-state"><h3>No matching cards</h3><p>Try switching the card filter above.</p></div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {filteredDetailCards.map((card: any) => {
                const cardNumber = detailCards.findIndex((item) => item.id === card.id) + 1;
                const isEditing = editingCardId === card.id;
                const typeLabel = CARD_TYPE_OPTIONS.find((opt) => opt.value === card.cardType)?.label ?? "Basic Q&A";
                const { explanationItem, detailItems, classificationItems } = getCardSummarySections(card);

                return (
                  <div
                    key={card.id}
                    className={`card pipeline-card-item${dragOverCardId === card.id ? " is-drag-over" : ""}${draggingCardId === card.id ? " is-dragging" : ""}`}
                    onDragEnter={(event) => {
                      const activeDragId = draggingCardIdRef.current || draggingCardId;
                      if (!isReviewer || editingCardId !== null || !activeDragId || activeDragId === card.id || reorderingCards) return;
                      event.preventDefault();
                      setDragOverCardId(card.id);
                    }}
                    onDragOver={(event) => {
                      const activeDragId = draggingCardIdRef.current || draggingCardId;
                      if (!isReviewer || editingCardId !== null || !activeDragId || activeDragId === card.id || reorderingCards) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      if (dragOverCardId !== card.id) setDragOverCardId(card.id);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceId = event.dataTransfer.getData("text/plain") || draggingCardIdRef.current || draggingCardId;
                      draggingCardIdRef.current = null;
                      setDraggingCardId(null);
                      setDragOverCardId(null);
                      if (!isReviewer || editingCardId !== null || !sourceId || sourceId === card.id || reorderingCards) return;

                      const sourceIndex = detailCards.findIndex((item) => item.id === sourceId);
                      const targetIndex = detailCards.findIndex((item) => item.id === card.id);
                      if (sourceIndex < 0 || targetIndex < 0) return;

                      const previousOrder = detailCards;
                      const reordered = [...detailCards];
                      const [movedCard] = reordered.splice(sourceIndex, 1);
                      reordered.splice(targetIndex, 0, movedCard);
                      void saveCardOrder(reordered, previousOrder);
                    }}
                  >
                    {isEditing ? (
                      <>
                        <div className="pipeline-card-header">
                          <div className="pipeline-card-header-left">
                            <span className="pipeline-card-index">{cardNumber}.</span>
                          </div>
                          <div className="pipeline-card-header-right">
                            <span className="pipeline-card-type">{typeLabel}</span>
                            <span className={`badge pipeline-status-badge ${card.cardStatus === "APPROVED" ? "badge-green" : card.cardStatus === "REJECTED" ? "badge-red" : "badge-yellow"}`}>
                              {CARD_STATUS_LABELS[card.cardStatus] ?? card.cardStatus}
                            </span>
                          </div>
                        </div>
                        <div className="card-builder-layout edit-existing-card-layout">
                        <section className="card-builder-content">
                          <div className="card-builder-column-heading">
                            <h3>
                              {(() => {
                                const rawLabel = (card?.front || card?.clozeText || card?.caseStem || "").trim();
                                if (!rawLabel) return `Editing card ${cardNumber}`;
                                const shortLabel = rawLabel.length > 90 ? `${rawLabel.slice(0, 87)}…` : rawLabel;
                                return `Editing: “${shortLabel}”`;
                              })()}
                            </h3>
                          </div>
                          <div className="create-card-type">
                            <div className="form-group create-card-field">
                              <label htmlFor={`pipeline-edit-card-type-${card.id}`}>Card type</label>
                              <select
                                id={`pipeline-edit-card-type-${card.id}`}
                                className="create-card-input"
                                value={editCardType}
                                onChange={(event) => changeEditedCardType(event.target.value as CardType)}
                                disabled={cardActionId === card.id}
                              >
                                {CARD_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                              </select>
                            </div>
                            <span className="create-card-hint">Changing type resets case-stem, table/flowchart data, and selected images; the question and answer are kept.</span>
                          </div>
                          <div className="edit-existing-card-fields">
                            {["basic", "image"].includes(editCardType) && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-question-${card.id}`}>Question *</label>
                                  <textarea
                                    id={`pipeline-edit-question-${card.id}`}
                                    className="create-card-input create-card-textarea"
                                    value={editFront}
                                    maxLength={sopSettings.questionMaxChars}
                                    onChange={(event) => setEditFront(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-answer-${card.id}`}>Answer *</label>
                                  <textarea
                                    id={`pipeline-edit-answer-${card.id}`}
                                    className="create-card-input create-card-textarea"
                                    value={editBack}
                                    maxLength={sopSettings.answerMaxChars}
                                    onChange={(event) => setEditBack(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                              </>
                            )}
                            {editCardType === "cloze" && (
                              <div className="form-group create-card-field">
                                <label htmlFor={`pipeline-edit-cloze-${card.id}`}>Cloze text *</label>
                                <textarea
                                  id={`pipeline-edit-cloze-${card.id}`}
                                  className="create-card-input create-card-textarea"
                                  value={editFront}
                                  maxLength={sopSettings.questionMaxChars}
                                  onChange={(event) => setEditFront(event.target.value)}
                                  disabled={cardActionId === card.id}
                                />
                                <span className="create-card-hint">Put the hidden answer in [square brackets].</span>
                              </div>
                            )}
                            {editCardType === "case_stem" && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-case-stem-${card.id}`}>Case stem *</label>
                                  <textarea
                                    id={`pipeline-edit-case-stem-${card.id}`}
                                    className="create-card-input create-card-textarea"
                                    value={editCaseStem}
                                    maxLength={10000}
                                    onChange={(event) => setEditCaseStem(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-question-${card.id}`}>Question (optional)</label>
                                  <textarea
                                    id={`pipeline-edit-question-${card.id}`}
                                    className="create-card-input create-card-explanation"
                                    value={editFront}
                                    onChange={(event) => setEditFront(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-answer-${card.id}`}>Answer *</label>
                                  <textarea
                                    id={`pipeline-edit-answer-${card.id}`}
                                    className="create-card-input create-card-textarea"
                                    value={editBack}
                                    maxLength={sopSettings.answerMaxChars}
                                    onChange={(event) => setEditBack(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                              </>
                            )}
                            {editCardType === "flowchart" && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-question-${card.id}`}>Question or prompt (optional)</label>
                                  <textarea
                                    id={`pipeline-edit-question-${card.id}`}
                                    className="create-card-input create-card-explanation"
                                    value={editFront}
                                    onChange={(event) => setEditFront(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field create-card-rich-field">
                                  <label>Flowchart *</label>
                                  <FlowchartEditor
                                    value={editCardData.flowchart ?? { nodes: [], edges: [] }}
                                    onChange={(flowchart) => setEditCardData({ flowchart })}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-answer-${card.id}`}>Answer note (optional)</label>
                                  <textarea
                                    id={`pipeline-edit-answer-${card.id}`}
                                    className="create-card-input create-card-explanation"
                                    value={editBack}
                                    onChange={(event) => setEditBack(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                              </>
                            )}
                            {editCardType === "table" && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-question-${card.id}`}>Question or prompt (optional)</label>
                                  <textarea
                                    id={`pipeline-edit-question-${card.id}`}
                                    className="create-card-input create-card-explanation"
                                    value={editFront}
                                    onChange={(event) => setEditFront(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field create-card-rich-field">
                                  <label>Table *</label>
                                  <TableEditor
                                    value={editCardData.table ?? { columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" }}
                                    onChange={(table) => setEditCardData({ table })}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`pipeline-edit-answer-${card.id}`}>Answer note (optional)</label>
                                  <textarea
                                    id={`pipeline-edit-answer-${card.id}`}
                                    className="create-card-input create-card-explanation"
                                    value={editBack}
                                    onChange={(event) => setEditBack(event.target.value)}
                                    disabled={cardActionId === card.id}
                                  />
                                </div>
                              </>
                            )}
                            {editCardType === "image" && (
                              <div className="form-group create-card-field">
                                <label htmlFor={`pipeline-edit-image-${card.id}`}>Replace image</label>
                                {card.cardType === "image" && card.imageUrl && <img className="rich-card-image-preview" src={card.imageUrl} alt="Current card" />}
                                <input
                                  id={`pipeline-edit-image-${card.id}`}
                                  className="create-card-input"
                                  type="file"
                                  accept="image/jpeg,image/png,image/gif,image/webp"
                                  onChange={(event) => setEditImageFile(event.currentTarget.files?.[0] ?? null)}
                                  disabled={cardActionId === card.id}
                                />
                              </div>
                            )}
                            <div className="form-group create-card-field create-card-metadata-field">
                              <label htmlFor={`pipeline-edit-explanation-${card.id}`} className="create-card-optional-label">Explanation <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
                              <textarea
                                id={`pipeline-edit-explanation-${card.id}`}
                                className="create-card-input create-card-explanation"
                                value={editExplanation}
                                maxLength={sopSettings.explanationMaxChars}
                                onChange={(event) => setEditExplanation(event.target.value)}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field create-card-metadata-field">
                              <label htmlFor={`pipeline-edit-reference-${card.id}`} className="create-card-optional-label">Reference <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
                              <input
                                id={`pipeline-edit-reference-${card.id}`}
                                className="create-card-input"
                                value={editReference}
                                maxLength={2000}
                                onChange={(event) => setEditReference(event.target.value)}
                                placeholder="URL, textbook, or citation"
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field create-card-metadata-field">
                              <label>PYT</label>
                              <PyqSelector
                                idPrefix={`pipeline-edit-${card.id}`}
                                isPyq={editIsPyq}
                                pyqExam={editPyqExam}
                                pyqOtherExam={editPyqOtherExam}
                                pyqMonth={editPyqMonth}
                                pyqYear={editPyqYear}
                                onTogglePyq={(next) => {
                                  setEditIsPyq(next);
                                  if (!next) {
                                    setEditPyqExam("");
                                    setEditPyqOtherExam("");
                                    setEditPyqMonth("");
                                    setEditPyqYear("");
                                  }
                                }}
                                onExamChange={setEditPyqExam}
                                onOtherExamChange={setEditPyqOtherExam}
                                onMonthChange={setEditPyqMonth}
                                onYearChange={setEditPyqYear}
                                examOptions={builderConfig.pyqExams}
                                minYear={builderConfig.pyqMinYear}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field">
                              <label htmlFor={`pipeline-edit-personal-note-${card.id}`}>Internal note</label>
                              <textarea
                                id={`pipeline-edit-personal-note-${card.id}`}
                                className="create-card-input create-card-explanation"
                                value={editPersonalNote}
                                onChange={(event) => setEditPersonalNote(event.target.value)}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                          </div>
                        </section>
                        <aside className="card-builder-details">
                          <div className="card-builder-column-heading" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                            <h3 style={{ margin: 0 }}>Classification</h3>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              <button
                                type="button"
                                onClick={() => setEditingCardId(null)}
                                disabled={cardActionId === card.id}
                                style={{ ...btnSecondary, padding: "5px 10px", fontSize: 12 }}
                              >
                                Cancel edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCardSave(card)}
                                disabled={cardActionId === card.id}
                                style={{ ...btnPrimary, padding: "5px 12px", fontSize: 12 }}
                              >
                                {cardActionId === card.id ? "Saving..." : "Save changes"}
                              </button>
                            </div>
                          </div>
                          <div className="create-card-taxonomy-grid">
                            <div className="form-group create-card-field">
                              <label id={`pipeline-edit-cognitive-tag-label-${card.id}`}>Cognitive Tag</label>
                              <CognitiveTagDropdown
                                value={editCategory}
                                onChange={(nextTag) => {
                                  setEditCategory(nextTag);
                                  setEditForgetabilityProbability(String(getAutoForgetabilityProbability(nextTag, editMemoryBehaviorTag, builderConfig)));
                                }}
                                options={builderConfig.cognitiveTags}
                                labelId={`pipeline-edit-cognitive-tag-label-${card.id}`}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field">
                              <label id={`pipeline-edit-memory-tag-label-${card.id}`}>Memory-Behavior Tags</label>
                              <MemoryBehaviorTagDropdown
                                value={editMemoryBehaviorTag}
                                onChange={(nextTag) => {
                                  setEditMemoryBehaviorTag(nextTag);
                                  setEditForgetabilityProbability(String(getAutoForgetabilityProbability(editCategory, nextTag, builderConfig)));
                                }}
                                options={builderConfig.memoryBehaviorTags}
                                labelId={`pipeline-edit-memory-tag-label-${card.id}`}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field">
                              <label>Forgetability Probability <span className="create-card-hint">(auto)</span></label>
                              <div className="difficulty-pills" role="radiogroup" aria-label={`Edit forgetability probability for card ${cardNumber}`}>
                                {[0, 1, 2, 3, 4].map((level) => {
                                  const active = editForgetabilityProbability === String(level);
                                  return (
                                    <button
                                      key={level}
                                      type="button"
                                      role="radio"
                                      aria-checked={active}
                                      className={`difficulty-pill${active ? " is-active" : ""}`}
                                      onClick={() => setEditForgetabilityProbability(String(level))}
                                      disabled={cardActionId === card.id}
                                    >
                                      {level}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="form-group create-card-field">
                              <label id={`pipeline-edit-difficulty-tags-label-${card.id}`}>Difficulty Tags</label>
                              <DifficultyTagDropdown
                                value={editDifficultyTag}
                                onChange={(nextTag) => {
                                  setEditDifficultyTag(nextTag);
                                  setEditDifficulty(String(getAutoDifficultyLevel(nextTag, editChallengeTag, builderConfig)));
                                }}
                                options={builderConfig.difficultyTags}
                                labelId={`pipeline-edit-difficulty-tags-label-${card.id}`}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field">
                              <label id={`pipeline-edit-challenge-tags-label-${card.id}`}>Challenge Tags</label>
                              <ChallengeTagDropdown
                                value={editChallengeTag}
                                onChange={(nextTag) => {
                                  setEditChallengeTag(nextTag);
                                  setEditDifficulty(String(getAutoDifficultyLevel(editDifficultyTag, nextTag, builderConfig)));
                                }}
                                options={builderConfig.challengeTags}
                                labelId={`pipeline-edit-challenge-tags-label-${card.id}`}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <div className="form-group create-card-field">
                              <label>Difficulty <span className="create-card-hint">(auto)</span></label>
                              <div className="difficulty-pills" role="radiogroup" aria-label={`Edit difficulty for card ${cardNumber}`}>
                                {[0, 1, 2, 3, 4].map((level) => {
                                  const active = editDifficulty === String(level);
                                  return (
                                    <button
                                      key={level}
                                      type="button"
                                      role="radio"
                                      aria-checked={active}
                                      className={`difficulty-pill${active ? " is-active" : ""}`}
                                      onClick={() => setEditDifficulty(String(level))}
                                      disabled={cardActionId === card.id}
                                    >
                                      {level}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="form-group create-card-field is-stacked">
                              <div className="exam-relevance-header">
                                <label id={`pipeline-edit-exam-relevance-label-${card.id}`}>Exam Relevance Tags</label>
                                <span className="create-card-hint">Select all that apply</span>
                              </div>
                              <ExamRelevanceTagChecklist
                                value={editExamRelevanceTags}
                                onChange={setEditExamRelevanceTags}
                                options={builderConfig.examRelevanceTags}
                                labelId={`pipeline-edit-exam-relevance-label-${card.id}`}
                                disabled={cardActionId === card.id}
                              />
                            </div>
                            <RepeatProbabilityPreview
                              breakdown={calculateRepeatProbability({
                                isPyq: editIsPyq,
                                pyqExam: editPyqExam || null,
                                pyqOtherExam: editPyqOtherExam || null,
                                pyqMonth: editPyqMonth || null,
                                pyqYear: editPyqYear ? Number(editPyqYear) : null,
                                examRelevanceTags: editExamRelevanceTags,
                                category: editCategory,
                                challengeTag: editChallengeTag || null,
                                difficultyTag: editDifficultyTag || null,
                                scopePyqCards: [
                                  ...detailCards.filter((c) => c.id !== card.id),
                                  ...crossDeckPyqCards,
                                ],
                                builderConfig,
                              })}
                            />
                          </div>
                        </aside>
                        <div className="edit-existing-card-actions">
                          <button onClick={() => setEditingCardId(null)} disabled={cardActionId === card.id} style={btnSecondary}>Cancel</button>
                          <button onClick={() => handleCardSave(card)} disabled={cardActionId === card.id} style={btnPrimary}>
                            {cardActionId === card.id ? "Saving..." : "Save changes"}
                          </button>
                        </div>
                        </div>
                      </>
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
                                      {(card.cardType === "cloze" ? card.clozeText ?? card.front : card.front) || "—"}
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
                                {CARD_STATUS_LABELS[card.cardStatus] ?? card.cardStatus}
                              </span>
                              {isReviewer && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/content/create?deckId=${selectedDeck.id}&cardId=${card.id}&returnTo=/content/decks`)}
                                    disabled={editingCardId !== null || cardActionId !== null}
                                    title="Edit card"
                                    aria-label={`Edit card ${cardNumber}`}
                                    className="pipeline-icon-btn"
                                  >
                                    <Pencil size={13} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={editingCardId !== null || cardActionId !== null}
                                    onClick={() => {
                                      setFlagPopoverFor(flagPopoverFor === card.id ? null : card.id);
                                      setFlagDraftNote((card as any).flagNote ?? "");
                                    }}
                                    title="Flag card with note"
                                    aria-label={`Flag card ${cardNumber}`}
                                    className="pipeline-icon-btn"
                                    style={(card as any).flagNote ? { color: "#d97706", borderColor: "rgba(217,119,6,0.5)" } : undefined}
                                  >
                                    <Flag size={13} aria-hidden="true" />
                                  </button>
                                  {card.cardStatus !== "REJECTED" && (
                                    <button
                                      type="button"
                                      disabled={editingCardId !== null || cardActionId !== null}
                                      onClick={() => setCardRejectTarget(card)}
                                      title="Reject card"
                                      aria-label={`Reject card ${cardNumber}`}
                                      className="pipeline-icon-btn is-reject"
                                    >
                                      <X size={14} aria-hidden="true" />
                                    </button>
                                  )}
                                  {card.cardStatus !== "APPROVED" && (
                                    <button
                                      type="button"
                                      disabled={editingCardId !== null || cardActionId !== null}
                                      onClick={() => handleCardApprove(card.id)}
                                      title="Approve card"
                                      aria-label={`Approve card ${cardNumber}`}
                                      className="pipeline-icon-btn is-approve"
                                    >
                                      <Check size={14} aria-hidden="true" />
                                    </button>
                                  )}
                                  {detailCards.length > 1 && (
                                    <button
                                      type="button"
                                      draggable={!reorderingCards}
                                      onDragStart={(event) => {
                                        event.dataTransfer.effectAllowed = "move";
                                        event.dataTransfer.setData("text/plain", card.id);
                                        draggingCardIdRef.current = card.id;
                                        setDraggingCardId(card.id);
                                      }}
                                      onDragEnd={() => {
                                        draggingCardIdRef.current = null;
                                        setDraggingCardId(null);
                                        setDragOverCardId(null);
                                      }}
                                      title="Drag to reorder"
                                      aria-label={`Drag card ${cardNumber} to reorder`}
                                      className={`pipeline-drag-handle${reorderingCards ? " is-busy" : ""}`}
                                    >
                                      <GripVertical size={14} aria-hidden="true" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                            {renderCardSummaryItems(classificationItems, "pipeline-card-classification")}
                          </div>
                        </div>

                        {card.cardType === "flowchart" && card.cardData?.flowchart && (
                          <div style={{ marginTop: 10 }}>
                            <FlowchartDiagram value={card.cardData.flowchart} />
                          </div>
                        )}

                        {card.cardType === "table" && card.cardData?.table && (
                          <div className="card-preview-table-scroll" style={{ marginTop: 10 }}>
                            <table className="card-preview-table">
                              <tbody>
                                {[card.cardData.table.columns, ...card.cardData.table.rows].map((row: string[], rowIndex: number) => (
                                  <tr key={rowIndex}>
                                    {card.cardData.table.columns.map((_: string, columnIndex: number) => {
                                      const merge = card.cardData.table.merges?.find((item: any) =>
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

                        {card.imageUrl && (
                          <img src={card.imageUrl} alt="Card reference" style={{ display: "block", maxWidth: "100%", maxHeight: 220, objectFit: "contain", marginTop: 10 }} />
                        )}

                        {(() => {
                          const cardSopIssues = checkSopGuidelinesDetailed(
                            {
                              cardType: card.cardType as CardType,
                              front: card.front,
                              back: card.back,
                              explanation: card.explanation ?? "",
                              reference: card.reference ?? "",
                              clozeText: card.clozeText ?? "",
                              caseStem: card.caseStem ?? "",
                              imageOcclusions: Array.isArray(card.cardData?.image?.occlusions) ? card.cardData.image.occlusions : undefined,
                              table: card.cardType === "table" ? card.cardData?.table : undefined,
                              flowchart: card.cardType === "flowchart" ? card.cardData?.flowchart : undefined,
                              difficultyTag: card.difficultyTag ?? null,
                            },
                            sopSettings,
                          );
                          if (cardSopIssues.length === 0) return null;
                          const hasSeriousError = cardSopIssues.some((i) => i.severity === "error");
                          return (
                            <div
                              role="alert"
                              data-testid={`pipeline-card-sop-alert-${card.id}`}
                              style={{
                                marginTop: 12,
                                padding: "10px 12px",
                                borderRadius: 8,
                                border: `1px solid ${hasSeriousError ? "rgba(239,68,68,0.35)" : "rgba(217,119,6,0.35)"}`,
                                background: hasSeriousError ? "rgba(239,68,68,0.08)" : "rgba(217,119,6,0.08)",
                                fontSize: 12.5,
                                color: hasSeriousError ? "var(--red, #dc2626)" : "#b45309",
                              }}
                            >
                              <ul style={{ margin: "0 0 0 18px", padding: 0 }}>
                                {cardSopIssues.map((issue, idx) => (
                                  <li key={`${issue.field}-${idx}`}>
                                    <strong style={{ textTransform: "capitalize" }}>{issue.field}:</strong> {issue.message}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        })()}
                      </>
                    )}

                    {flagPopoverFor === card.id && (
                      <div style={{ marginTop: 10, padding: 10, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <input
                          value={flagDraftNote}
                          onChange={(e) => setFlagDraftNote(e.target.value)}
                          placeholder="Add quick flag note for this card (e.g. rephrase question, check image)..."
                          style={{ flex: 1, minWidth: 220, padding: "6px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 13 }}
                        />
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: "5px 10px", fontSize: 12 }}
                          onClick={async () => {
                            try {
                              const res = await api.flagCard(card.id, flagDraftNote.trim() || null);
                              setDetailCards((prev) => prev.map((c) => c.id === card.id ? { ...c, flagNote: res.flagNote } : c));
                              setFlagPopoverFor(null);
                            } catch (e: any) {
                              setActionError(e.message);
                            }
                          }}
                        >
                          Save Flag
                        </button>
                        {(card as any).flagNote && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            onClick={async () => {
                              try {
                                await api.flagCard(card.id, null);
                                setDetailCards((prev) => prev.map((c) => c.id === card.id ? { ...c, flagNote: null } : c));
                                setFlagPopoverFor(null);
                              } catch (e: any) {
                                setActionError(e.message);
                              }
                            }}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    )}

                    {(card as any).flagNote && flagPopoverFor !== card.id && (
                      <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: "rgba(217,119,6,0.1)", border: "1px solid rgba(217,119,6,0.3)", fontSize: 12.5, color: "#b45309" }}>
                        <strong>Flagged note:</strong> {(card as any).flagNote}
                      </div>
                    )}

                    {card.cardStatus === "REJECTED" && (card.rejectionTag || card.rejectionNote) && (
                      <div style={{ marginTop: 14, padding: 12, borderRadius: 8, background: "rgba(239,68,68,0.08)", color: "var(--text-secondary)", fontSize: 13 }}>
                        {card.rejectionTag && <div><b>Rejection reason:</b> {card.rejectionTag.replace(/_/g, " ")}</div>}
                        {card.rejectionNote && <div style={{ marginTop: 4 }}><b>Reviewer note:</b> {card.rejectionNote}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        );
      })()}

      {cardRejectTarget && (
        <CardRejectModal
          cardLabel={`Card ${detailCards.findIndex((card) => card.id === cardRejectTarget.id) + 1}`}
          saving={cardActionId === cardRejectTarget.id}
          onClose={() => setCardRejectTarget(null)}
          onConfirm={(tag, note) => handleCardReject(cardRejectTarget.id, tag, note)}
        />
      )}

      {rejectTarget && (
        <RejectModal
          deck={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onConfirm={(reason) => handleReject(rejectTarget.id, reason)}
        />
      )}
      {renaming && (
        <div style={overlay}>
          <div style={modal} role="dialog" aria-modal="true" aria-label="Rename Deck">
            <h3 style={{ marginBottom: 16 }}>Rename Deck</h3>
            <div className="form-group">
              <label>Deck title</label>
              <input className="create-card-input" value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button onClick={() => setRenaming(null)} style={btnSecondary}>Cancel</button>
              <button onClick={handleRename} disabled={!renameTitle.trim()} style={btnPrimary}>Save Name</button>
            </div>
          </div>
        </div>
      )}
      {showCreate && (
        <CreateDeckModal
          creators={creators}
          educatorTrackId={activeTrackId || undefined}
          ssSubject={activeSsSubject || undefined}
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); loadData(); }}
        />
      )}
    </div>
  );
}

// ── Inline styles for modals & pagination ───────────────────────────────────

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
  borderRadius: 10, padding: "10px 18px", fontSize: 14, fontWeight: 600, cursor: "pointer",
};

const btnSecondary: React.CSSProperties = {
  background: "transparent", color: "var(--text-secondary)",
  border: "1px solid var(--border)", borderRadius: 10,
  padding: "10px 18px", fontSize: 14, cursor: "pointer",
};

const btnDanger: React.CSSProperties = {
  background: "var(--red)", color: "#fff", border: "none",
  borderRadius: 10, padding: "10px 18px", fontSize: 14, fontWeight: 600, cursor: "pointer",
};

function paginationBtn(active: boolean): React.CSSProperties {
  return {
    padding: "7px 12px", borderRadius: 8, fontSize: 13, fontWeight: 500,
    cursor: "pointer", border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
    background: active ? "var(--accent-subtle)" : "transparent",
    color: active ? "var(--accent-hover)" : "var(--text-secondary)",
    minWidth: 34, textAlign: "center",
  };
}
