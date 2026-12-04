import { useEffect, useState } from "react";
import { GripVertical, UserRound } from "lucide-react";
import { CARD_TYPE_OPTIONS, checkSopGuidelines, DEFAULT_SOP_SETTINGS, MEMORY_BEHAVIOR_TAGS, type CardType, type CardTypeData, type FlowchartCardData, type MemoryBehaviorTag, type SopSettings, type TableCardData } from "@flashcards/shared";
import { api } from "../api";
import { parseClozeInput, previewCloze } from "../cloze";
import { CardPreview } from "../components/CardPreview";
import { FlowchartEditor, TableEditor } from "../components/RichCardEditors";
import { recognizeTableImage } from "../tableOcr";

type ContentDeck = {
  id: string;
  title: string;
  description?: string | null;
  status?: string;
  cardCount?: number;
  creator?: { id: string; email: string; displayName?: string | null } | null;
  creatorId?: string | null;
  subjectId?: string | null;
  topicId?: string | null;
  subtopicId?: string | null;
  targetCardCount?: number | null;
  deadline?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

const DECK_STATUS_COLORS: Record<string, string> = {
  DRAFT: "badge-yellow",
  SUBMITTED: "badge-blue",
  UNDER_REVIEW: "badge-purple",
  REJECTED: "badge-red",
  APPROVED: "badge-green",
  PUBLISHED: "badge-green",
};

const DECK_STATUSES = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "REJECTED", "APPROVED", "PUBLISHED"];

function getDeckAssigneeId(deck: ContentDeck) {
  return deck.creatorId ?? deck.creator?.id ?? "";
}

function getDateValue(value?: string | null) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatCompactDeadline(value?: string | null) {
  if (!value || getDateValue(value) === null) return "—";
  return new Date(value)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    .replace(" ", "-")
    .toUpperCase();
}

function getMemoryBehaviorTag(value?: string | null) {
  return MEMORY_BEHAVIOR_TAGS.find((tag) => tag.value === value);
}

function MemoryBehaviorTagDropdown({
  value,
  onChange,
  labelId,
  disabled = false,
}: {
  value: MemoryBehaviorTag | "";
  onChange: (value: MemoryBehaviorTag | "") => void;
  labelId: string;
  disabled?: boolean;
}) {
  const selectedTag = getMemoryBehaviorTag(value);

  return (
    <details className="memory-behavior-dropdown" aria-labelledby={labelId} aria-disabled={disabled}>
      <summary
        className="memory-behavior-summary"
        tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
      >
        {selectedTag ? (
          <span className="memory-behavior-selected">
            <strong>{selectedTag.label}</strong>
            <span>{selectedTag.description}</span>
          </span>
        ) : (
          <span className="memory-behavior-placeholder">Select a tag</span>
        )}
      </summary>
      <div className="memory-behavior-options" role="listbox" aria-labelledby={labelId}>
        <button
          type="button"
          className="memory-behavior-option"
          role="option"
          aria-selected={!value}
          disabled={disabled}
          onClick={(event) => {
            onChange("");
            event.currentTarget.closest("details")?.removeAttribute("open");
          }}
        >
          <strong>No tag</strong>
        </button>
        {MEMORY_BEHAVIOR_TAGS.map((tag) => (
          <button
            key={tag.value}
            type="button"
            className="memory-behavior-option"
            role="option"
            aria-selected={value === tag.value}
            disabled={disabled}
            onClick={(event) => {
              onChange(tag.value);
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
          >
            <strong>{tag.label}</strong>
            <span>{tag.description}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

export function CreateContentPage() {
  const [flow, setFlow] = useState<"choose" | "new-deck" | "existing-deck" | "cards">("choose");
  const [creators, setCreators] = useState<any[]>([]);
  const [taxonomy, setTaxonomy] = useState<any[]>([]);
  const [contentDecks, setContentDecks] = useState<ContentDeck[]>([]);
  const [deckStatusFilter, setDeckStatusFilter] = useState("ALL");
  const [deckAssigneeFilter, setDeckAssigneeFilter] = useState("ALL");
  const [deckSubjectFilter, setDeckSubjectFilter] = useState("ALL");
  const [deckSubtopicFilter, setDeckSubtopicFilter] = useState("ALL");
  const [deckSortBy, setDeckSortBy] = useState("recently-modified");
  const [deckId, setDeckId] = useState("");
  const [deckTitle, setDeckTitle] = useState("");
  const [description, setDescription] = useState("");
  const [creatorId, setCreatorId] = useState("");
  const [targetCardCount, setTargetCardCount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [subtopicId, setSubtopicId] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [explanation, setExplanation] = useState("");
  const [personalNote, setPersonalNote] = useState("");
  const [reference, setReference] = useState("");
  const [cardType, setCardType] = useState<CardType>("basic");
  const [cardPreviewOpen, setCardPreviewOpen] = useState(false);
  const [category, setCategory] = useState("factual");
  const [difficulty, setDifficulty] = useState("2");
  const [memoryBehaviorTag, setMemoryBehaviorTag] = useState<MemoryBehaviorTag | "">("");
  const [clozeText, setClozeText] = useState("");
  const [caseStem, setCaseStem] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [flowchartData, setFlowchartData] = useState<FlowchartCardData>({ nodes: [], edges: [] });
  const [tableData, setTableData] = useState<TableCardData>({ columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" });
  const [tableInputMode, setTableInputMode] = useState<"manual" | "ocr">("manual");
  const [tableOcrProgress, setTableOcrProgress] = useState<number | null>(null);
  const [sopSettings, setSopSettings] = useState<SopSettings>(DEFAULT_SOP_SETTINGS);
  const [existingCards, setExistingCards] = useState<any[]>([]);
  const [existingCardsLoaded, setExistingCardsLoaded] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editCardType, setEditCardType] = useState<CardType>("basic");
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [editExplanation, setEditExplanation] = useState("");
  const [editReference, setEditReference] = useState("");
  const [editMemoryBehaviorTag, setEditMemoryBehaviorTag] = useState<MemoryBehaviorTag | "">("");
  const [editPersonalNote, setEditPersonalNote] = useState("");
  const [editCategory, setEditCategory] = useState<"factual" | "conceptual">("factual");
  const [editDifficulty, setEditDifficulty] = useState("2");
  const [editCaseStem, setEditCaseStem] = useState("");
  const [editCardData, setEditCardData] = useState<CardTypeData>({});
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [savingDeck, setSavingDeck] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [savingEditedCard, setSavingEditedCard] = useState(false);
  const [loadingExistingCards, setLoadingExistingCards] = useState(false);
  const [reorderingCards, setReorderingCards] = useState(false);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    Promise.all([api.creators(), api.getTaxonomy(), api.contentDecks(), api.sopSettings()])
      .then(([c, t, decks, settings]) => {
        setCreators(c);
        setTaxonomy(t);
        setContentDecks(decks);
        setSopSettings(settings);
      })
      .catch((e: any) => setError(`Could not load content setup: ${e.message}`));
  }, []);

  const subject = taxonomy.find((item) => item.id === subjectId);
  const topic = subject?.topics?.find((item: any) => item.id === topicId);
  const selectedSubtopic = topic?.subtopics?.find((item: any) => item.id === subtopicId);
  const availableDeckSubtopics = taxonomy.flatMap((subjectItem: any) => (
    deckSubjectFilter === "ALL" || subjectItem.id === deckSubjectFilter
      ? (subjectItem.topics ?? []).flatMap((topicItem: any) => (
        (topicItem.subtopics ?? []).map((subtopic: any) => ({
          ...subtopic,
          subjectId: subjectItem.id,
          subjectName: subjectItem.name,
          topicName: topicItem.name,
        }))
      ))
      : []
  ));
  const filteredContentDecks = contentDecks
    .filter((deck) => {
      const matchesStatus = deckStatusFilter === "ALL" || (deck.status ?? "DRAFT") === deckStatusFilter;
      const matchesAssignee = deckAssigneeFilter === "ALL" || getDeckAssigneeId(deck) === deckAssigneeFilter;
      const matchesSubject = deckSubjectFilter === "ALL" || deck.subjectId === deckSubjectFilter;
      const matchesSubtopic = deckSubtopicFilter === "ALL" || deck.subtopicId === deckSubtopicFilter;
      return matchesStatus && matchesAssignee && matchesSubject && matchesSubtopic;
    })
    .sort((a, b) => {
      if (deckSortBy === "deadline-asc" || deckSortBy === "deadline-desc") {
        const aDeadline = getDateValue(a.deadline);
        const bDeadline = getDateValue(b.deadline);
        if (aDeadline === null) return bDeadline === null ? 0 : 1;
        if (bDeadline === null) return -1;
        return deckSortBy === "deadline-asc" ? aDeadline - bDeadline : bDeadline - aDeadline;
      }
      if (deckSortBy === "recently-created") {
        return (getDateValue(b.createdAt) ?? 0) - (getDateValue(a.createdAt) ?? 0);
      }
      if (deckSortBy === "title-asc") {
        return a.title.localeCompare(b.title);
      }
      return (getDateValue(b.updatedAt) ?? getDateValue(b.createdAt) ?? 0)
        - (getDateValue(a.updatedAt) ?? getDateValue(a.createdAt) ?? 0);
    });
  const selectedDeckCardCount = existingCardsLoaded
    ? existingCards.length
    : contentDecks.find((deck) => deck.id === deckId)?.cardCount ?? existingCards.length;
  const parsedCloze = cardType === "cloze" ? parseClozeInput(clozeText.trim()) : null;
  const clozeAnswer = parsedCloze && typeof parsedCloze !== "string" ? parsedCloze.answer : "";

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  function chooseImage(file: File | null) {
    setImageFile(file);
    setImagePreviewUrl(file ? URL.createObjectURL(file) : "");
  }

  async function importTableImage(file: File | null) {
    if (!file) return;
    setError("");
    setTableOcrProgress(0);
    try {
      const recognized = await recognizeTableImage(file, setTableOcrProgress);
      setTableData(recognized);
      setTableInputMode("ocr");
      setSuccess("Table text detected. Review and correct the cells before adding the card.");
    } catch (e: any) {
      setError(`Could not read the table image: ${e.message}`);
    } finally {
      setTableOcrProgress(null);
    }
  }

  function resetCardFields() {
    setCardPreviewOpen(false);
    setFront("");
    setBack("");
    setExplanation("");
    setPersonalNote("");
    setReference("");
    setMemoryBehaviorTag("");
    setClozeText("");
    setCaseStem("");
    setImageFile(null);
    setImagePreviewUrl("");
    setFlowchartData({ nodes: [], edges: [] });
    setTableData({ columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" });
    setTableInputMode("manual");
    setEditingCardId(null);
  }

  function selectDeck(id: string) {
    setError("");
    setSuccess("");
    resetCardFields();
    setExistingCards([]);
    setExistingCardsLoaded(false);
    const deck = contentDecks.find((item) => item.id === id);
    if (!deck) return;

    setDeckId(deck.id);
    setDeckTitle(deck.title);
    setDescription(deck.description ?? "");
    setCreatorId(deck.creatorId ?? "");
    setTargetCardCount(deck.targetCardCount?.toString() ?? "");
    setDeadline(deck.deadline ? new Date(deck.deadline).toISOString().slice(0, 10) : "");
    setSubjectId(deck.subjectId ?? "");
    setTopicId(deck.topicId ?? "");
    setSubtopicId(deck.subtopicId ?? "");
  }

  function continueWithExistingDeck(id: string) {
    setError("");
    setSuccess("");
    selectDeck(id);
    setFlow("cards");
  }

  async function loadExistingCards(id: string) {
    setLoadingExistingCards(true);
    setError("");
    try {
      const cards = await api.contentDeckCards(id);
      setExistingCards(cards);
      setExistingCardsLoaded(true);
    } catch (e: any) {
      setError(`Could not load cards for this deck: ${e.message}`);
    } finally {
      setLoadingExistingCards(false);
    }
  }

  function startEditingCard(card: any) {
    if (card.cardStatus === "APPROVED") return;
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
    setEditPersonalNote(card.personalNote ?? "");
    setEditCategory(card.category === "conceptual" ? "conceptual" : "factual");
    setEditDifficulty(String(card.difficulty ?? 2));
    setEditCaseStem(card.caseStem ?? "");
    setEditCardData((card.cardData ?? {}) as CardTypeData);
    setEditImageFile(null);
    setError("");
    setSuccess("");
  }

  function changeExistingCardType(type: CardType) {
    setEditCardType(type);
    setEditCaseStem("");
    setEditCardData({});
    setEditImageFile(null);
  }

  async function saveExistingCard(card: any) {
    const type = editCardType;
    if (["basic", "image"].includes(type) && (!editFront.trim() || !editBack.trim())) {
      setError("Question and answer are required.");
      return;
    }
    if (type === "case_stem" && (!editCaseStem.trim() || !editBack.trim())) {
      setError("Case stem and answer are required.");
      return;
    }
    if (type === "image" && (card.cardType !== "image" || !card.imageUrl) && !editImageFile) {
      setError("Choose an image for this card.");
      return;
    }
    if (type === "flowchart" && (
      !editCardData.flowchart?.nodes.length
      || editCardData.flowchart.nodes.some((node) => !node.label.trim())
      || editCardData.flowchart.edges.some((edge) => edge.fromNodeId === edge.toNodeId)
    )) {
      setError("Add a label to every flowchart node and connect different nodes.");
      return;
    }
    if (type === "table" && !editCardData.table?.rows.some((row) => row.some((cell) => cell.trim()))) {
      setError("Add content to at least one table cell.");
      return;
    }

    const parsedEditCloze = type === "cloze" ? parseClozeInput(editFront.trim()) : null;
    if (typeof parsedEditCloze === "string") {
      setError(parsedEditCloze);
      return;
    }
    const clozeText = parsedEditCloze?.clozeText;
    const answer = parsedEditCloze?.answer ?? editBack.trim();
    const shouldCheckSop = ["basic", "cloze", "image"].includes(type)
      || (editFront.trim().length > 0 && editBack.trim().length > 0);
    const sopViolations = shouldCheckSop
      ? checkSopGuidelines(editFront.trim(), answer, editExplanation.trim(), sopSettings)
      : [];
    if (sopViolations.length > 0) {
      setError(`Fix the following issues before saving: ${sopViolations.join(" ")}`);
      return;
    }
    const updatedCardData: CardTypeData | undefined = type === "flowchart"
      ? editCardData.flowchart ? { flowchart: editCardData.flowchart } : undefined
      : type === "table" ? editCardData.table ? { table: editCardData.table } : undefined : undefined;

    setSavingEditedCard(true);
    setError("");
    setSuccess("");
    try {
      const updated = await api.updateContentCard(card.id, {
        cardType: type,
        front: editFront.trim(),
        clozeText: type === "cloze" ? clozeText : null,
        back: answer,
        explanation: editExplanation.trim() || null,
        reference: editReference.trim() || null,
        memoryBehaviorTag: editMemoryBehaviorTag || null,
        personalNote: editPersonalNote.trim() || null,
        category: editCategory,
        difficulty: Number(editDifficulty),
        caseStem: type === "case_stem" ? editCaseStem.trim() : null,
        cardData: updatedCardData ?? null,
      });
      if (editImageFile && type === "image") {
        try {
          const uploaded = await api.uploadContentCardImage(card.id, editImageFile);
          updated.imageUrl = uploaded.imageUrl;
        } catch (e: any) {
          setExistingCards((cards) => cards.map((item) => item.id === card.id ? { ...item, ...updated } : item));
          throw new Error(`Card details were saved, but its image could not be uploaded: ${e.message}`);
        }
      }
      setExistingCards((cards) => cards.map((item) => item.id === card.id ? { ...item, ...updated } : item));
      setEditingCardId(null);
      setSuccess("Card updated.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingEditedCard(false);
    }
  }

  async function saveCardOrder(reordered: any[], previousOrder: any[]) {
    setReorderingCards(true);
    setExistingCards(reordered);
    setError("");
    try {
      await api.reorderContentCards(deckId, reordered.map((card) => card.id));
    } catch (e: any) {
      setExistingCards(previousOrder);
      setError(e.message);
    } finally {
      setReorderingCards(false);
    }
  }

  function startNewDeck() {
    setDeckId("");
    setDeckTitle("");
    setDescription("");
    setCreatorId("");
    setTargetCardCount("");
    setDeadline("");
    setSubjectId("");
    setTopicId("");
    setSubtopicId("");
    resetCardFields();
    setError("");
    setSuccess("");
    setFlow("new-deck");
  }

  async function createDeck() {
    if (!deckTitle.trim()) return;
    setSavingDeck(true);
    setError("");
    setSuccess("");
    try {
      const deck = await api.createContentDeck({
        title: deckTitle.trim(),
        description: description.trim() || undefined,
        creatorId: creatorId || undefined,
        targetCardCount: targetCardCount ? Number(targetCardCount) : undefined,
        deadline: deadline || undefined,
        subjectId: subjectId || undefined,
        topicId: topicId || undefined,
        subtopicId: subtopicId || undefined,
      });
      setContentDecks((decks) => [
        {
          ...deck,
          id: deck.id,
          title: deck.title,
          description: deck.description,
          creatorId: deck.assignedTo ?? deck.ownerUserId ?? (creatorId || null),
          targetCardCount: deck.targetCardCount ?? (targetCardCount ? Number(targetCardCount) : null),
          deadline: deck.deadline ?? (deadline || null),
          subjectId: deck.subjectId ?? (subjectId || null),
          topicId: deck.topicId ?? (topicId || null),
          subtopicId: deck.subtopicId ?? (subtopicId || null),
          cardCount: 0,
        },
        ...decks.filter((item) => item.id !== deck.id),
      ]);
      setDeckId(deck.id);
      setExistingCards([]);
      setExistingCardsLoaded(false);
      setSuccess(`Deck created: ${deck.title}`);
      setFlow("cards");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingDeck(false);
    }
  }

  async function saveDeckEssentials() {
    if (!deckId || !deckTitle.trim()) {
      setError("Deck title is required.");
      return;
    }
    setSavingDeck(true);
    setError("");
    setSuccess("");
    try {
      const updated = await api.updateContentDeck(deckId, {
        title: deckTitle.trim(),
        description: description.trim() || null,
        creatorId: creatorId || null,
        targetCardCount: targetCardCount ? Number(targetCardCount) : null,
        deadline: deadline || null,
        subjectId: subjectId || null,
        topicId: topicId || null,
        subtopicId: subtopicId || null,
      });
      setDeckTitle(updated.title);
      setContentDecks((decks) => decks.map((deck) => deck.id === deckId ? { ...deck, ...updated } : deck));
      setSuccess("Deck essentials updated.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingDeck(false);
    }
  }

  const activeText = cardType === "cloze" ? clozeText : front;
  const hasSopQuestion = ["basic", "cloze", "image"].includes(cardType)
    || (front.trim().length > 0 && back.trim().length > 0);
  const writingWarnings = hasSopQuestion
    ? checkSopGuidelines(activeText, cardType === "cloze" ? clozeAnswer : back, explanation, sopSettings)
    : [];

  async function createCard() {
    if (!deckId) return setError("Create or select a deck before adding cards.");
    if (loadingExistingCards) return setError("Wait for the deck's existing cards to finish loading.");
    if (["basic", "image"].includes(cardType) && (!front.trim() || !back.trim())) {
      return setError("Question and answer are required.");
    }
    if (cardType === "cloze" && typeof parsedCloze === "string") {
      return setError(parsedCloze);
    }
    if (cardType === "image" && !imageFile) {
      return setError("Choose an image for this card.");
    }
    if (cardType === "flowchart" && (
      flowchartData.nodes.length === 0
      || flowchartData.nodes.some((node) => !node.label.trim())
      || flowchartData.edges.some((edge) => edge.fromNodeId === edge.toNodeId)
    )) {
      return setError("Add a label to every flowchart node and connect different nodes.");
    }
    if (cardType === "table" && !tableData.rows.some((row) => row.some((cell) => cell.trim()))) {
      return setError("Add content to at least one table cell.");
    }
    if (cardType === "case_stem" && (!caseStem.trim() || !back.trim())) {
      return setError("Case stem and answer are required.");
    }
    if (writingWarnings.length > 0) {
      return setError(`Fix the following issues before submitting: ${writingWarnings.join(" ")}`);
    }
    setSavingCard(true);
    setError("");
    setSuccess("");
    try {
      const card = await api.createContentCard(deckId, {
        front: cardType === "cloze" ? clozeText.trim() : front.trim(),
        back: cardType === "cloze" ? clozeAnswer : back.trim(),
        explanation: explanation.trim() || undefined,
        reference: reference.trim() || undefined,
        memoryBehaviorTag: memoryBehaviorTag || undefined,
        personalNote: personalNote.trim() || undefined,
        difficulty: Number(difficulty),
        cardType,
        category: category as "factual" | "conceptual",
        clozeText: cardType === "cloze" ? clozeText.trim() : undefined,
        caseStem: cardType === "case_stem" ? caseStem.trim() : undefined,
        cardData: cardType === "flowchart"
          ? { flowchart: flowchartData }
          : cardType === "table" ? { table: tableData } : undefined,
        subjectId: subjectId || undefined,
        topicId: topicId || undefined,
        subtopicId: subtopicId || undefined,
      });
      let uploadError = "";
      if (cardType === "image" && imageFile) {
        try {
          const uploaded = await api.uploadContentCardImage(card.id, imageFile);
          card.imageUrl = uploaded.imageUrl;
        } catch (e: any) {
          uploadError = e.message;
        }
      }
      if (existingCardsLoaded) {
        setExistingCards((items) => [...items, card]);
      }
      setContentDecks((decks) => decks.map((deck) => (
        deck.id === deckId ? { ...deck, cardCount: (deck.cardCount ?? 0) + 1 } : deck
      )));
      resetCardFields();
      if (uploadError) {
        setError(`Card added, but its image could not be uploaded: ${uploadError}. Edit the card to try again.`);
      } else {
        setSuccess("Card added to the deck.");
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingCard(false);
    }
  }

  const inputStyle: React.CSSProperties = { width: "100%", padding: "11px 13px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 14 };
  const primaryButton: React.CSSProperties = { background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "12px 16px", fontWeight: 700, cursor: "pointer" };
  const backButton: React.CSSProperties = { background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", cursor: "pointer" };
  function renderDeckEssentialsFields(mode: "create" | "edit") {
    const isCreating = mode === "create";
    const idPrefix = isCreating ? "new-deck" : "edit-deck";
    const submitLabel = isCreating ? "Create deck and continue" : "Save deck essentials";
    const savingLabel = isCreating ? "Creating..." : "Saving...";

    return (
      <div className="create-deck-essentials-fields">
        <div className="create-deck-essentials-row">
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-title`}>Deck title *</label>
            <input id={`${idPrefix}-title`} value={deckTitle} onChange={(event) => setDeckTitle(event.target.value)} placeholder="e.g. Cardiology Basics" style={inputStyle} />
          </div>
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-description`}>Description</label>
            <textarea id={`${idPrefix}-description`} rows={1} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What should learners understand?" style={inputStyle} />
          </div>
        </div>
        <div className="create-deck-essentials-triple-row">
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-creator`}>Assign creator</label>
            <select id={`${idPrefix}-creator`} value={creatorId} onChange={(event) => setCreatorId(event.target.value)} style={inputStyle}>
              <option value="">Unassigned</option>
              {creators.map((creator) => <option key={creator.id} value={creator.id}>{creator.displayName || creator.email}</option>)}
            </select>
          </div>
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-target`}>Target cards</label>
            <input id={`${idPrefix}-target`} type="number" min="1" value={targetCardCount} onChange={(event) => setTargetCardCount(event.target.value)} style={inputStyle} placeholder="50" />
          </div>
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-deadline`}>Deadline</label>
            <input id={`${idPrefix}-deadline`} type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} style={inputStyle} />
          </div>
        </div>
        <div className="create-deck-essentials-triple-row">
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-subject`}>Subject</label>
            <select id={`${idPrefix}-subject`} value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setTopicId(""); setSubtopicId(""); }} style={inputStyle}>
              <option value="">Select subject</option>
              {taxonomy.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-topic`}>Topic</label>
            <select id={`${idPrefix}-topic`} value={topicId} onChange={(event) => { setTopicId(event.target.value); setSubtopicId(""); }} disabled={!subjectId} style={inputStyle}>
              <option value="">Select topic</option>
              {subject?.topics?.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
          <div className="form-group create-deck-essentials-stacked">
            <label htmlFor={`${idPrefix}-subtopic`}>Subtopic</label>
            <select id={`${idPrefix}-subtopic`} value={subtopicId} onChange={(event) => setSubtopicId(event.target.value)} disabled={!topicId} style={inputStyle}>
              <option value="">Select subtopic</option>
              {topic?.subtopics?.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
        </div>
        <button
          onClick={isCreating ? createDeck : saveDeckEssentials}
          disabled={!deckTitle.trim() || savingDeck}
          style={primaryButton}
        >
          {savingDeck ? savingLabel : submitLabel}
        </button>
      </div>
    );
  }

  return (
    <div className={`create-content-page ${flow === "existing-deck" ? "existing-deck-view" : ""} ${flow === "new-deck" ? "new-deck-view" : ""}`}>
      <div className="page-header">
        {flow === "existing-deck" || flow === "cards" || flow === "new-deck" ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              onClick={() => setFlow(flow === "cards" ? "existing-deck" : "choose")}
              style={{ ...backButton, padding: "6px 10px", fontSize: 18, lineHeight: 1 }}
              aria-label={flow === "cards" ? "Back to existing decks" : "Back"}
            >
              ←
            </button>
            <h1 style={{ margin: 0 }}>
              {flow === "cards" ? "Card builder" : flow === "existing-deck" ? "Existing decks" : "Deck essentials"}
            </h1>
          </div>
        ) : (
          <h1>Create Content</h1>
        )}
        {flow === "choose" && <p>Create a new deck or continue adding cards to an existing deck</p>}
      </div>

      {(error || success) && (
        <div style={{ marginBottom: 18, padding: "12px 14px", borderRadius: 8, border: `1px solid ${error ? "var(--red)" : "var(--green)"}`, background: error ? "rgba(239,68,68,.08)" : "rgba(16,185,129,.08)", color: error ? "var(--red)" : "var(--green)", fontSize: 14 }}>
          {error || success}
        </div>
      )}

      {flow === "choose" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
          <section className="card">
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Create a new deck</h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 20 }}>Set up deck essentials, then add cards.</p>
            <button onClick={startNewDeck} style={primaryButton}>Create a new deck</button>
          </section>
          <section className="card">
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Continue with an existing deck</h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 20 }}>Choose an existing deck and continue adding cards.</p>
            <button onClick={() => setFlow("existing-deck")} style={primaryButton}>View existing decks</button>
          </section>
        </div>
      )}

      {flow === "new-deck" && (
        <section className="card create-new-deck-essentials">
          {renderDeckEssentialsFields("create")}
        </section>
      )}

      {flow === "existing-deck" && (
        <section className="card">
          {contentDecks.length === 0 ? (
            <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>No existing decks are available yet.</p>
          ) : (
            <>
              <div className="previous-deck-filters">
                <div className="form-group">
                  <label htmlFor="previous-deck-subject">Subject</label>
                  <select
                    id="previous-deck-subject"
                    value={deckSubjectFilter}
                    onChange={(event) => {
                      setDeckSubjectFilter(event.target.value);
                      setDeckSubtopicFilter("ALL");
                    }}
                    style={inputStyle}
                  >
                    <option value="ALL">All subjects</option>
                    {taxonomy.map((subjectItem: any) => <option key={subjectItem.id} value={subjectItem.id}>{subjectItem.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="previous-deck-subtopic">Subtopic</label>
                  <select id="previous-deck-subtopic" value={deckSubtopicFilter} onChange={(event) => setDeckSubtopicFilter(event.target.value)} style={inputStyle}>
                    <option value="ALL">All subtopics</option>
                    {availableDeckSubtopics.map((subtopic: any) => (
                      <option key={subtopic.id} value={subtopic.id}>
                        {deckSubjectFilter === "ALL" ? `${subtopic.subjectName} · ` : ""}
                        {subtopic.topicName} · {subtopic.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="previous-deck-status">Status</label>
                  <select id="previous-deck-status" value={deckStatusFilter} onChange={(event) => setDeckStatusFilter(event.target.value)} style={inputStyle}>
                    <option value="ALL">All statuses</option>
                    {DECK_STATUSES.map((status) => <option key={status} value={status}>{status.replace(/_/g, " ")}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="previous-deck-assignee">Assigned to</label>
                  <select id="previous-deck-assignee" value={deckAssigneeFilter} onChange={(event) => setDeckAssigneeFilter(event.target.value)} style={inputStyle}>
                    <option value="ALL">Anyone</option>
                    <option value="">Unassigned</option>
                    {creators.map((creator) => <option key={creator.id} value={creator.id}>{creator.displayName || creator.email}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="previous-deck-sort">Arrange by</label>
                  <select id="previous-deck-sort" value={deckSortBy} onChange={(event) => setDeckSortBy(event.target.value)} style={inputStyle}>
                    <option value="recently-modified">Recently modified</option>
                    <option value="deadline-asc">Deadline: soonest first</option>
                    <option value="deadline-desc">Deadline: latest first</option>
                    <option value="recently-created">Recently created</option>
                    <option value="title-asc">Title: A to Z</option>
                  </select>
                </div>
              </div>
              {filteredContentDecks.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>No decks match these filters.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {filteredContentDecks.map((deck) => {
                    const status = deck.status ?? "DRAFT";
                    const creator = creators.find((item) => item.id === deck.creatorId) ?? deck.creator;
                    const deckSubject = taxonomy.find((item) => item.id === deck.subjectId);
                    const deckTopic = deckSubject?.topics?.find((item: any) => item.id === deck.topicId);
                    const deckSubtopic = deckTopic?.subtopics?.find((item: any) => item.id === deck.subtopicId);
                    const topicPath = [deckTopic?.name, deckSubtopic?.name].filter(Boolean).join(" · ");
                    return (
                      <button
                        key={deck.id}
                        className="previous-deck-option"
                        onClick={() => continueWithExistingDeck(deck.id)}
                        disabled={loadingExistingCards}
                        style={{ opacity: loadingExistingCards ? 0.65 : 1, cursor: loadingExistingCards ? "wait" : "pointer" }}
                      >
                        <span className="previous-deck-option-main">
                          <span className="previous-deck-subject">{deckSubject?.name ?? "No subject"}</span>
                          <span className="previous-deck-topic">{topicPath || "No topic or subtopic"}</span>
                          <strong>{deck.title}</strong>
                        </span>
                        <span className="previous-deck-option-details">
                          <span className="previous-deck-option-detail">
                            <strong>
                              {deck.targetCardCount
                                ? `${deck.cardCount ?? 0}/${deck.targetCardCount} cards`
                                : `${deck.cardCount ?? 0} cards`}
                            </strong>
                          </span>
                          <span className="previous-deck-option-detail">
                            <span className={`badge ${DECK_STATUS_COLORS[status] ?? "badge-yellow"}`} style={{ padding: "3px 8px", fontSize: 10 }}>
                              {status.replace(/_/g, " ")}
                            </span>
                          </span>
                          <span className="previous-deck-option-detail previous-deck-assignee">
                            <UserRound size={14} aria-hidden="true" />
                            <strong>{creator?.displayName || creator?.email || "Unassigned"}</strong>
                          </span>
                          <span className="previous-deck-option-detail previous-deck-deadline">
                            <span>Deadline</span>
                            <strong>
                              {formatCompactDeadline(deck.deadline)}
                            </strong>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
          {loadingExistingCards && <p style={{ color: "var(--text-secondary)", fontSize: 13, marginTop: 12 }}>Loading cards for the selected deck…</p>}
        </section>
      )}

      {flow === "cards" && (
        <>
          <div className="create-card-deckbar">
            <div className="create-card-deck-context">
              <div className="create-card-deck-context-grid">
                <div className="create-card-deck-context-column">
                  <span>ADDING CARDS TO</span>
                  <div className="create-card-deck-title-value">
                    <span>Deck Title:</span>
                    <strong>{deckTitle}</strong>
                  </div>
                </div>
                <div className="create-card-deck-context-column">
                  <span>Subject</span>
                  <strong>{subject?.name || "—"}</strong>
                </div>
                <div className="create-card-deck-context-column">
                  <span>Topic</span>
                  <strong>{topic?.name || "—"}</strong>
                </div>
                <div className="create-card-deck-context-column">
                  <span>Subtopic</span>
                  <strong>{selectedSubtopic?.name || "—"}</strong>
                </div>
              </div>
            </div>
          </div>
          <details className="card create-deck-essentials">
            <summary>Deck essentials</summary>
            {renderDeckEssentialsFields("edit")}
          </details>
          {selectedDeckCardCount > 0 && (
            <details
              className="card create-card-existing"
              onToggle={(event) => {
                if (event.currentTarget.open && !existingCardsLoaded && !loadingExistingCards) {
                  void loadExistingCards(deckId);
                }
              }}
            >
              <summary>Existing cards ({loadingExistingCards ? "Loading…" : selectedDeckCardCount})</summary>
              {loadingExistingCards && <p style={{ marginTop: 14, color: "var(--text-secondary)", fontSize: 13 }}>Loading existing cards…</p>}
              {!loadingExistingCards && !existingCardsLoaded && (
                <button type="button" onClick={() => void loadExistingCards(deckId)} style={{ ...backButton, marginTop: 14 }}>
                  Retry loading existing cards
                </button>
              )}
              {existingCardsLoaded && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 520, overflowY: "auto", marginTop: 14 }}>
                {existingCards.map((card, index) => (
                  <article
                    key={card.id}
                    onDragOver={(event) => {
                      if (!draggingCardId || draggingCardId === card.id || reorderingCards) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDragOverCardId(card.id);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceId = event.dataTransfer.getData("text/plain") || draggingCardId;
                      setDragOverCardId(null);
                      if (!sourceId || sourceId === card.id || reorderingCards) return;

                      const sourceIndex = existingCards.findIndex((item) => item.id === sourceId);
                      const targetIndex = existingCards.findIndex((item) => item.id === card.id);
                      if (sourceIndex < 0 || targetIndex < 0) return;

                      const previousOrder = existingCards;
                      const reordered = [...existingCards];
                      const [movedCard] = reordered.splice(sourceIndex, 1);
                      reordered.splice(targetIndex, 0, movedCard);
                      void saveCardOrder(reordered, previousOrder);
                    }}
                    onClick={() => editingCardId !== card.id && startEditingCard(card)}
                    onKeyDown={(event) => {
                      if (editingCardId !== card.id && (event.key === "Enter" || event.key === " ")) {
                        event.preventDefault();
                        startEditingCard(card);
                      }
                    }}
                    role={card.cardStatus === "APPROVED" ? undefined : "button"}
                    tabIndex={card.cardStatus === "APPROVED" ? undefined : 0}
                    style={{ padding: "10px 12px", border: `1px solid ${dragOverCardId === card.id ? "var(--accent)" : "var(--border)"}`, borderRadius: 8, background: "var(--bg-card-hover)", opacity: draggingCardId === card.id ? 0.55 : 1, cursor: card.cardStatus === "APPROVED" ? "default" : "pointer" }}
                  >
                    {editingCardId === card.id ? (
                      <div className="card-builder-layout edit-existing-card-layout" onClick={(event) => event.stopPropagation()}>
                        <section className="card-builder-content">
                          <div className="card-builder-column-heading">
                            <h3>Edit card {index + 1}</h3>
                          </div>
                          <div className="create-card-type">
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-card-type-${card.id}`}>Card type</label>
                              <select id={`edit-card-type-${card.id}`} className="create-card-input" value={editCardType} onChange={(event) => changeExistingCardType(event.target.value as CardType)} disabled={savingEditedCard}>
                                {CARD_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                              </select>
                            </div>
                            <span className="create-card-hint">Changing type resets case-stem, table/flowchart data, and selected images; the question and answer are kept.</span>
                          </div>
                          <div className="edit-existing-card-fields">
                            {["basic", "image"].includes(editCardType) && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-question-${card.id}`}>Question *</label>
                                  <textarea id={`edit-question-${card.id}`} className="create-card-input create-card-textarea" value={editFront} maxLength={sopSettings.questionMaxChars} onChange={(event) => setEditFront(event.target.value)} disabled={savingEditedCard} />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-answer-${card.id}`}>Answer *</label>
                                  <textarea id={`edit-answer-${card.id}`} className="create-card-input create-card-textarea" value={editBack} maxLength={sopSettings.answerMaxChars} onChange={(event) => setEditBack(event.target.value)} disabled={savingEditedCard} />
                                </div>
                              </>
                            )}
                            {editCardType === "cloze" && (
                              <div className="form-group create-card-field">
                                <label htmlFor={`edit-question-${card.id}`}>Cloze text *</label>
                                <textarea id={`edit-question-${card.id}`} className="create-card-input create-card-textarea" value={editFront} maxLength={sopSettings.questionMaxChars} onChange={(event) => setEditFront(event.target.value)} disabled={savingEditedCard} />
                                <span className="create-card-hint">Put the hidden answer in [square brackets].</span>
                              </div>
                            )}
                            {editCardType === "case_stem" && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-case-stem-${card.id}`}>Case stem *</label>
                                  <textarea id={`edit-case-stem-${card.id}`} className="create-card-input create-card-textarea" value={editCaseStem} maxLength={10000} onChange={(event) => setEditCaseStem(event.target.value)} disabled={savingEditedCard} />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-question-${card.id}`}>Question (optional)</label>
                                  <textarea id={`edit-question-${card.id}`} className="create-card-input create-card-explanation" value={editFront} onChange={(event) => setEditFront(event.target.value)} disabled={savingEditedCard} />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-answer-${card.id}`}>Answer *</label>
                                  <textarea id={`edit-answer-${card.id}`} className="create-card-input create-card-textarea" value={editBack} maxLength={sopSettings.answerMaxChars} onChange={(event) => setEditBack(event.target.value)} disabled={savingEditedCard} />
                                </div>
                              </>
                            )}
                            {editCardType === "flowchart" && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-question-${card.id}`}>Question or prompt (optional)</label>
                                  <textarea id={`edit-question-${card.id}`} className="create-card-input create-card-explanation" value={editFront} onChange={(event) => setEditFront(event.target.value)} disabled={savingEditedCard} />
                                </div>
                                <div className="form-group create-card-field">
                                  <label>Flowchart *</label>
                                  <FlowchartEditor
                                    value={editCardData.flowchart ?? { nodes: [], edges: [] }}
                                    onChange={(flowchart) => setEditCardData({ flowchart })}
                                    disabled={savingEditedCard}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-answer-${card.id}`}>Answer note (optional)</label>
                                  <textarea id={`edit-answer-${card.id}`} className="create-card-input create-card-explanation" value={editBack} onChange={(event) => setEditBack(event.target.value)} disabled={savingEditedCard} />
                                </div>
                              </>
                            )}
                            {editCardType === "table" && (
                              <>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-question-${card.id}`}>Question or prompt (optional)</label>
                                  <textarea id={`edit-question-${card.id}`} className="create-card-input create-card-explanation" value={editFront} onChange={(event) => setEditFront(event.target.value)} disabled={savingEditedCard} />
                                </div>
                                <div className="form-group create-card-field">
                                  <label>Table *</label>
                                  <TableEditor
                                    value={editCardData.table ?? { columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" }}
                                    onChange={(table) => setEditCardData({ table })}
                                    disabled={savingEditedCard}
                                  />
                                </div>
                                <div className="form-group create-card-field">
                                  <label htmlFor={`edit-answer-${card.id}`}>Answer note (optional)</label>
                                  <textarea id={`edit-answer-${card.id}`} className="create-card-input create-card-explanation" value={editBack} onChange={(event) => setEditBack(event.target.value)} disabled={savingEditedCard} />
                                </div>
                              </>
                            )}
                            {editCardType === "image" && (
                              <div className="form-group create-card-field">
                                <label htmlFor={`edit-card-image-${card.id}`}>Replace image</label>
                                {card.cardType === "image" && card.imageUrl && <img className="rich-card-image-preview" src={card.imageUrl} alt="Current card" />}
                                <input id={`edit-card-image-${card.id}`} className="create-card-input" type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={(event) => setEditImageFile(event.currentTarget.files?.[0] ?? null)} disabled={savingEditedCard} />
                              </div>
                            )}
                            <div className="form-group create-card-field create-card-metadata-field">
                              <label htmlFor={`edit-explanation-${card.id}`} className="create-card-optional-label">Explanation <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
                              <textarea id={`edit-explanation-${card.id}`} className="create-card-input create-card-explanation" value={editExplanation} maxLength={sopSettings.explanationMaxChars} onChange={(event) => setEditExplanation(event.target.value)} disabled={savingEditedCard} />
                            </div>
                            <div className="form-group create-card-field create-card-metadata-field">
                              <label htmlFor={`edit-reference-${card.id}`} className="create-card-optional-label">Reference <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
                              <input id={`edit-reference-${card.id}`} className="create-card-input" value={editReference} maxLength={2000} onChange={(event) => setEditReference(event.target.value)} placeholder="URL, textbook, or citation" disabled={savingEditedCard} />
                            </div>
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-personal-note-${card.id}`}>Internal note</label>
                              <textarea id={`edit-personal-note-${card.id}`} className="create-card-input create-card-explanation" value={editPersonalNote} onChange={(event) => setEditPersonalNote(event.target.value)} disabled={savingEditedCard} />
                            </div>
                          </div>
                        </section>
                        <aside className="card-builder-details">
                          <div className="card-builder-column-heading">
                            <h3>Classification</h3>
                          </div>
                          <div className="create-card-taxonomy-grid">
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-category-${card.id}`}>Category</label>
                              <select id={`edit-category-${card.id}`} className="create-card-input" value={editCategory} onChange={(event) => setEditCategory(event.target.value as "factual" | "conceptual")} disabled={savingEditedCard}>
                                <option value="factual">Factual</option>
                                <option value="conceptual">Conceptual</option>
                              </select>
                            </div>
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-difficulty-${card.id}`}>Difficulty</label>
                              <select id={`edit-difficulty-${card.id}`} className="create-card-input" value={editDifficulty} onChange={(event) => setEditDifficulty(event.target.value)} disabled={savingEditedCard}>
                                {[0, 1, 2, 3, 4].map((level) => <option key={level} value={level}>{level}</option>)}
                              </select>
                            </div>
                            <div className="form-group create-card-field">
                              <label id={`edit-memory-behavior-label-${card.id}`}>Memory-Behavior Tags</label>
                              <MemoryBehaviorTagDropdown
                                value={editMemoryBehaviorTag}
                                onChange={setEditMemoryBehaviorTag}
                                labelId={`edit-memory-behavior-label-${card.id}`}
                                disabled={savingEditedCard}
                              />
                            </div>
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-difficulty-tags-${card.id}`}>Difficulty Tags</label>
                              <select id={`edit-difficulty-tags-${card.id}`} className="create-card-input" defaultValue="" disabled={savingEditedCard}>
                                <option value="">Options will be added later</option>
                              </select>
                            </div>
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-card-function-tags-${card.id}`}>Card Function Tags</label>
                              <select id={`edit-card-function-tags-${card.id}`} className="create-card-input" defaultValue="" disabled={savingEditedCard}>
                                <option value="">Options will be added later</option>
                              </select>
                            </div>
                            <div className="form-group create-card-field">
                              <label htmlFor={`edit-exam-relevance-tag-${card.id}`}>Exam Relevance Tag</label>
                              <select id={`edit-exam-relevance-tag-${card.id}`} className="create-card-input" defaultValue="" disabled={savingEditedCard}>
                                <option value="">Options will be added later</option>
                              </select>
                            </div>
                          </div>
                        </aside>
                        <div className="edit-existing-card-actions">
                          <button onClick={() => setEditingCardId(null)} disabled={savingEditedCard} style={backButton}>Cancel</button>
                          <button onClick={() => saveExistingCard(card)} disabled={savingEditedCard} style={primaryButton}>{savingEditedCard ? "Saving..." : "Save changes"}</button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr) minmax(0, 1fr) auto", gap: 10, alignItems: "start" }}>
                        <strong style={{ color: "var(--text-tertiary)" }}>{index + 1}.</strong>
                        <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{card.front}</div>
                        <div style={{ color: "var(--text-secondary)", fontSize: 14, overflowWrap: "anywhere" }}>{card.back}</div>
                        <div onClick={(event) => event.stopPropagation()} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          {card.cardStatus !== "APPROVED" && <button onClick={() => startEditingCard(card)} style={backButton} aria-label={`Edit card ${index + 1}`}>Edit</button>}
                          <button
                            type="button"
                            draggable={!reorderingCards}
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", card.id);
                              setDraggingCardId(card.id);
                            }}
                            onDragEnd={() => {
                              setDraggingCardId(null);
                              setDragOverCardId(null);
                            }}
                            title="Drag to reorder"
                            aria-label={`Drag card ${index + 1} to reorder`}
                            style={{ ...backButton, display: "flex", alignItems: "center", padding: "6px 7px", cursor: reorderingCards ? "wait" : "grab" }}
                          >
                            <GripVertical size={18} aria-hidden="true" />
                          </button>
                        </div>
                        {(card.explanation || card.reference || card.memoryBehaviorTag || card.tags?.length > 0) && (
                          <div style={{ gridColumn: "2 / 4", color: "var(--text-tertiary)", fontSize: 13 }}>
                            {card.explanation && <div>{card.explanation}</div>}
                            {card.reference && <div><b>Reference:</b> {card.reference}</div>}
                            {getMemoryBehaviorTag(card.memoryBehaviorTag) && (
                              <div>
                                <b>Memory-Behavior:</b>{" "}
                                <strong>{getMemoryBehaviorTag(card.memoryBehaviorTag)?.label}</strong>
                                {` — ${getMemoryBehaviorTag(card.memoryBehaviorTag)?.description}`}
                              </div>
                            )}
                            {card.tags?.length > 0 && <div><b>Tags:</b> {card.tags.map((tag: { name: string }) => tag.name).join(", ")}</div>}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                ))}
                </div>
              )}
            </details>
          )}
          <section className="card create-card-panel">
          {writingWarnings.length > 0 && (
            <div className="create-card-warning">
              <strong>Writing check</strong>
              <ul style={{ margin: "6px 0 0 18px" }}>{[...new Set(writingWarnings)].map((warning) => <li key={warning}>{warning}</li>)}</ul>
            </div>
          )}
          <div className="card-builder-layout">
            <section className="card-builder-content">
          <div className="create-card-type">
            <div className="form-group create-card-field">
              <label>Card type</label>
              <select className="create-card-input" value={cardType} onChange={(event) => setCardType(event.target.value as CardType)} disabled={!deckId}>
                {CARD_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
          </div>
          {cardType === "basic" && (
            <div className="form-group create-card-field"><label>Question *</label><textarea className="create-card-input create-card-textarea" value={front} maxLength={sopSettings.questionMaxChars} onChange={(e) => setFront(e.target.value)} disabled={!deckId} placeholder="Ask one clear, single-concept question" /></div>
          )}
          {cardType === "cloze" && (
            <div className="form-group create-card-field"><label>Cloze text * <span className="create-card-hint">(put the hidden answer in [square brackets])</span></label><textarea className="create-card-input create-card-textarea" value={clozeText} maxLength={sopSettings.questionMaxChars} onChange={(e) => setClozeText(e.target.value)} disabled={!deckId} placeholder="Red blood cells carry [oxygen]." />
              {clozeText.trim() && typeof parsedCloze === "object" && <div className="create-card-hint create-card-preview">Preview: {previewCloze(clozeText)}</div>}
            </div>
          )}
          {cardType === "image" && (
            <>
              <div className="form-group create-card-field">
                <label htmlFor="card-image">Card image *</label>
                <input id="card-image" className="create-card-input" type="file" accept="image/jpeg,image/png,image/gif,image/webp" disabled={!deckId} onChange={(event) => chooseImage(event.currentTarget.files?.[0] ?? null)} />
                {imagePreviewUrl && <img className="rich-card-image-preview" src={imagePreviewUrl} alt="Selected card preview" />}
              </div>
              <div className="form-group create-card-field"><label>Question *</label><textarea className="create-card-input create-card-textarea" value={front} maxLength={sopSettings.questionMaxChars} onChange={(e) => setFront(e.target.value)} disabled={!deckId} placeholder="Ask one clear question about the image" /></div>
            </>
          )}
          {cardType === "flowchart" && (
            <>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Question or prompt <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={front} onChange={(event) => setFront(event.target.value)} disabled={!deckId} placeholder="Optional context for this flowchart" /></div>
              <div className="form-group create-card-field">
                <label>Flowchart *</label>
                <FlowchartEditor value={flowchartData} onChange={setFlowchartData} disabled={!deckId} />
              </div>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Answer note <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={back} onChange={(event) => setBack(event.target.value)} disabled={!deckId} placeholder="Optional explanation shown after revealing the hidden details" /></div>
            </>
          )}
          {cardType === "table" && (
            <>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Question or prompt <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={front} onChange={(event) => setFront(event.target.value)} disabled={!deckId} placeholder="Optional question about the table" /></div>
              <div className="form-group create-card-field">
                <label>Table *</label>
                <div className="rich-card-mode-switch" role="group" aria-label="Table creation method">
                  <button type="button" className={tableInputMode === "manual" ? "selected" : ""} onClick={() => { setTableInputMode("manual"); setTableData((data) => ({ ...data, source: "manual" })); }} disabled={!deckId}>Build table</button>
                  <button type="button" className={tableInputMode === "ocr" ? "selected" : ""} onClick={() => setTableInputMode("ocr")} disabled={!deckId}>Import from image</button>
                </div>
                {tableInputMode === "ocr" && (
                  <div className="table-ocr-upload">
                    <label htmlFor="table-image">Upload a table image</label>
                    <input id="table-image" className="create-card-input" type="file" accept="image/*" disabled={!deckId || tableOcrProgress !== null} onChange={(event) => void importTableImage(event.currentTarget.files?.[0] ?? null)} />
                    {tableOcrProgress !== null && <span>Reading table on this device… {tableOcrProgress}%</span>}
                  </div>
                )}
                <TableEditor value={tableData} onChange={setTableData} disabled={!deckId} />
              </div>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Answer note <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={back} onChange={(event) => setBack(event.target.value)} disabled={!deckId} placeholder="Optional key fact shown after revealing the table" /></div>
            </>
          )}
          {cardType === "case_stem" && (
            <>
              <div className="form-group create-card-field"><label>Case stem *</label><textarea className="create-card-input create-card-textarea" value={caseStem} maxLength={10000} onChange={(event) => setCaseStem(event.target.value)} disabled={!deckId} placeholder="Enter the case details" /></div>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Question <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={front} onChange={(event) => setFront(event.target.value)} disabled={!deckId} placeholder="Add a question about the case, if needed" /></div>
            </>
          )}
          {["basic", "image", "case_stem"].includes(cardType) ? (
            <div className="form-group create-card-field"><label>Answer *</label><textarea className="create-card-input create-card-textarea" value={back} maxLength={sopSettings.answerMaxChars} onChange={(e) => setBack(e.target.value)} disabled={!deckId} placeholder="Provide a complete but concise answer" /></div>
          ) : cardType === "cloze" ? (
            <div className="form-group create-card-field"><label>Answer (from brackets)</label><input className="create-card-input" value={clozeAnswer} readOnly disabled={!deckId || !clozeAnswer} placeholder="The bracketed text becomes the answer" /></div>
          ) : null}
          <div className="form-group create-card-field create-card-metadata-field"><label className="create-card-optional-label">Explanation <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={explanation} maxLength={sopSettings.explanationMaxChars} onChange={(e) => setExplanation(e.target.value)} disabled={!deckId} placeholder="Add context that helps explain why the answer is correct" /></div>
          <div className="form-group create-card-field create-card-metadata-field"><label htmlFor="card-reference" className="create-card-optional-label">Reference <span className="create-card-hint create-card-optional-hint">(optional)</span></label><input id="card-reference" className="create-card-input" value={reference} maxLength={2000} onChange={(e) => setReference(e.target.value)} disabled={!deckId} placeholder="URL, textbook, or citation" /></div>
          <div className="create-card-note">
            <div className="form-group create-card-field"><label htmlFor="creator-note">Internal note</label><textarea id="creator-note" className="create-card-input create-card-explanation" value={personalNote} onChange={(e) => setPersonalNote(e.target.value)} disabled={!deckId} placeholder="Add an internal note" /></div>
          </div>

            </section>
            <aside className="card-builder-details">
              <div className="card-builder-column-heading">
                <h3>Classification</h3>
              </div>
          <div className="create-card-taxonomy-grid">
            <div className="form-group create-card-field"><label>Category</label><select className="create-card-input" value={category} onChange={(e) => setCategory(e.target.value)} disabled={!deckId}><option value="factual">Factual</option><option value="conceptual">Conceptual</option></select></div>
            <div className="form-group create-card-field"><label>Difficulty</label><select className="create-card-input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={!deckId}>{[0,1,2,3,4].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
            <div className="form-group create-card-field">
              <label id="memory-behavior-tags-label">Memory-Behavior Tags</label>
              <MemoryBehaviorTagDropdown
                value={memoryBehaviorTag}
                onChange={setMemoryBehaviorTag}
                labelId="memory-behavior-tags-label"
                disabled={!deckId}
              />
            </div>
            <div className="form-group create-card-field"><label htmlFor="difficulty-tags">Difficulty Tags</label><select id="difficulty-tags" className="create-card-input" defaultValue="" disabled={!deckId}><option value="">Options will be added later</option></select></div>
            <div className="form-group create-card-field"><label htmlFor="card-function-tags">Card Function Tags</label><select id="card-function-tags" className="create-card-input" defaultValue="" disabled={!deckId}><option value="">Options will be added later</option></select></div>
            <div className="form-group create-card-field"><label htmlFor="exam-relevance-tag">Exam Relevance Tag</label><select id="exam-relevance-tag" className="create-card-input" defaultValue="" disabled={!deckId}><option value="">Options will be added later</option></select></div>
          </div>
            </aside>
          </div>
          <div className="create-card-footer">
            <span>* Required</span>
            <div className="create-card-footer-actions">
              <button type="button" className="card-preview-open" onClick={() => setCardPreviewOpen(true)} disabled={!deckId}>Preview</button>
              <button className="create-card-submit" onClick={createCard} disabled={!deckId || savingCard || loadingExistingCards}>
                {loadingExistingCards ? "Loading cards..." : savingCard ? "Adding card..." : "Add card"}
              </button>
            </div>
          </div>
          </section>
        </>
      )}
      {cardPreviewOpen && flow === "cards" && (
        <CardPreview
          cardType={cardType}
          front={front}
          back={cardType === "cloze" ? clozeAnswer : back}
          clozeText={clozeText}
          caseStem={caseStem}
          imageUrl={imagePreviewUrl}
          flowchart={flowchartData}
          table={tableData}
          onClose={() => setCardPreviewOpen(false)}
        />
      )}
    </div>
  );
}
