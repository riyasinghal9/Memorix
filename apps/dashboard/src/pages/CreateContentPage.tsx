import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Braces, FileText, GitFork, GripVertical, Image as ImageIcon, MessageSquare, Table2, UserRound } from "lucide-react";
import { autoCorrectSopText, calculateRepeatProbability, CARD_TYPE_OPTIONS, checkSopGuidelines, checkSopGuidelinesDetailed, DEFAULT_SOP_SETTINGS, DIFFICULTY_TAGS, findSimilarQuestions, getAutoDifficultyLevel, getAutoForgetabilityProbability, getCardFontFamilyCss, MEMORY_BEHAVIOR_TAGS, normalizeCardBuilderConfig, normalizeCardCategory, normalizeCardTypeSopRules, normalizeChallengeTag, normalizeDifficultyTag, normalizeExamRelevanceTags, normalizePyqExam, normalizePyqMonth, normalizeSopEnforcement, sanitizePastedPlainText, type CardCategory, type CardType, type CardTypeData, type ChallengeTag, type DifficultyTag, type ExamRelevanceTag, type FlowchartCardData, type ImageOcclusionBox, type MemoryBehaviorTag, type PyqExam, type PyqMonth, type RepeatProbabilityPyqItem, type SimilarQuestionCandidate, type SopIssueField, type SopSettings, type TableCardData } from "@flashcards/shared";
import { api } from "../api";
import { useEducatorWorkspace } from "../context/EducatorWorkspaceContext";
import { parseClozeInput, previewCloze } from "../cloze";
import { CardPreview } from "../components/CardPreview";
import { FlowchartEditor, TableEditor } from "../components/RichCardEditors";
import { ImageOcclusionEditor } from "../components/ImageOcclusionEditor";
import { ChallengeTagDropdown, CognitiveTagDropdown, DifficultyTagDropdown, MemoryBehaviorTagDropdown } from "../components/MemoryBehaviorTagDropdown";
import { ExamRelevanceTagChecklist } from "../components/ExamRelevanceTagChecklist";
import { PyqSelector } from "../components/PyqSelector";
import { RepeatProbabilityPreview } from "../components/RepeatProbabilityPreview";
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
  const [autoCorrectNotice, setAutoCorrectNotice] = useState("");
  const [showSopOnSubmit, setShowSopOnSubmit] = useState(false);
  const [manualCapOverride, setManualCapOverride] = useState<Record<"front" | "back" | "explanation" | "clozeText" | "caseStem", boolean>>({
    front: false,
    back: false,
    explanation: false,
    clozeText: false,
    caseStem: false,
  });
  const [autoCapApplied, setAutoCapApplied] = useState<Record<"front" | "back" | "explanation" | "clozeText" | "caseStem", boolean>>({
    front: false,
    back: false,
    explanation: false,
    clozeText: false,
    caseStem: false,
  });
  const [category, setCategory] = useState<CardCategory>("factual");
  const [difficulty, setDifficulty] = useState("2");
  const [difficultyTag, setDifficultyTag] = useState<DifficultyTag | "">("");
  const [challengeTag, setChallengeTag] = useState<ChallengeTag | "">("");
  const [forgetabilityProbability, setForgetabilityProbability] = useState(() => String(getAutoForgetabilityProbability("factual", "")));
  const [memoryBehaviorTag, setMemoryBehaviorTag] = useState<MemoryBehaviorTag | "">("");
  const [examRelevanceTags, setExamRelevanceTags] = useState<string[]>([]);
  const [isPyq, setIsPyq] = useState(false);
  const [pyqExam, setPyqExam] = useState<PyqExam | "">("");
  const [pyqOtherExam, setPyqOtherExam] = useState("");
  const [pyqMonth, setPyqMonth] = useState<PyqMonth | "">("");
  const [pyqYear, setPyqYear] = useState("");
  const [keepClassificationOnAdd, setKeepClassificationOnAdd] = useState(false);
  const clozeInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [clozeText, setClozeText] = useState("");
  const [caseStem, setCaseStem] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [imageOcclusions, setImageOcclusions] = useState<ImageOcclusionBox[]>([]);
  const [crossDeckPyqCards, setCrossDeckPyqCards] = useState<RepeatProbabilityPyqItem[]>([]);
  const [scopeQuestions, setScopeQuestions] = useState<SimilarQuestionCandidate[]>([]);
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
  const [savingDeck, setSavingDeck] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [savingEditedCard, setSavingEditedCard] = useState(false);
  const [loadingExistingCards, setLoadingExistingCards] = useState(false);
  const [reorderingCards, setReorderingCards] = useState(false);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const { activeTrackId, activeSsSubject } = useEducatorWorkspace();
  const builderPanelRef = useRef<HTMLElement | null>(null);
  const autoEditHandledRef = useRef<string | null>(null);
  const resetAt = (location.state as { resetAt?: number } | null)?.resetAt;
  const searchParams = new URLSearchParams(location.search);
  const queryDeckId = searchParams.get("deckId") ?? "";
  const queryCardId = searchParams.get("cardId") ?? searchParams.get("editCardId") ?? "";
  const returnTo = searchParams.get("returnTo") ?? "";

  useEffect(() => {
    if (!resetAt) return;
    setFlow("choose");
    setDeckId("");
    setError("");
    setSuccess("");
    resetCardFields();
    setExistingCards([]);
    setExistingCardsLoaded(false);
  }, [resetAt]);

  useEffect(() => {
    Promise.all([
      api.creators(),
      api.getTaxonomy(activeTrackId || undefined),
      api.contentDecks({
        educatorTrackId: activeTrackId || undefined,
        ssSubject: activeSsSubject || undefined,
      }),
      api.sopSettings(),
    ])
      .then(([c, t, decks, settings]) => {
        setCreators(c);
        setTaxonomy(t);
        setContentDecks(decks);
        setSopSettings(settings);
      })
      .catch((e: any) => setError(`Could not load content setup: ${e.message}`));
  }, [activeTrackId, activeSsSubject]);

  useEffect(() => {
    if (!queryDeckId || contentDecks.length === 0) return;
    if (deckId !== queryDeckId) {
      const targetDeck = contentDecks.find((item) => item.id === queryDeckId);
      if (targetDeck) {
        autoEditHandledRef.current = null;
        continueWithExistingDeck(queryDeckId);
        void loadExistingCards(queryDeckId);
      }
    }
  }, [queryDeckId, contentDecks]);

  useEffect(() => {
    if (!queryCardId || !existingCardsLoaded || autoEditHandledRef.current === queryCardId) return;
    const targetCard = existingCards.find((item) => item.id === queryCardId);
    if (targetCard) {
      autoEditHandledRef.current = queryCardId;
      startEditingCard(targetCard);
    }
  }, [queryCardId, existingCardsLoaded, existingCards]);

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

  function resetCardFields(keepClassification = false) {
    setShowSopOnSubmit(false);
    setAutoCorrectNotice("");
    setCardPreviewOpen(false);
    setFront("");
    setBack("");
    setExplanation("");
    setPersonalNote("");
    setReference("");
    if (!keepClassification) {
      setMemoryBehaviorTag("");
      setDifficultyTag("");
      setChallengeTag("");
      setDifficulty("2");
      setExamRelevanceTags([]);
      setIsPyq(false);
      setPyqExam("");
      setPyqOtherExam("");
      setPyqMonth("");
      setPyqYear("");
      setForgetabilityProbability(String(getAutoForgetabilityProbability(category, "")));
    }
    setClozeText("");
    setCaseStem("");
    setImageFile(null);
    setImagePreviewUrl("");
    setImageOcclusions([]);
    setFlowchartData({ nodes: [], edges: [] });
    setTableData({ columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" });
    setTableInputMode("manual");
    setEditingCardId(null);
  }

  function wrapClozeSelection() {
    const input = clozeInputRef.current;
    if (!input) {
      setClozeText((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}[answer]`);
      return;
    }
    const start = input.selectionStart ?? clozeText.length;
    const end = input.selectionEnd ?? clozeText.length;
    const selected = clozeText.slice(start, end);
    const wrapped = selected.trim() ? `[${selected.trim()}]` : "[answer]";
    const next = `${clozeText.slice(0, start)}${wrapped}${clozeText.slice(end)}`;
    setClozeText(next);
    requestAnimationFrame(() => {
      input.focus();
      if (selected.trim()) {
        input.setSelectionRange(start + wrapped.length, start + wrapped.length);
      } else {
        input.setSelectionRange(start + 1, start + wrapped.length - 1);
      }
    });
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
      const [cards, authoringContext] = await Promise.all([
        api.contentDeckCards(id),
        api.contentDeckAuthoringContext(id).catch(() => null),
      ]);
      setExistingCards(cards);
      setExistingCardsLoaded(true);
      setCrossDeckPyqCards(authoringContext?.crossDeckPyqCards ?? []);
      setScopeQuestions(authoringContext?.scopeQuestions ?? []);
    } catch (e: any) {
      setError(`Could not load cards for this deck: ${e.message}`);
    } finally {
      setLoadingExistingCards(false);
    }
  }

  function startEditingCard(card: any) {
    const type = (card.cardType as CardType) || "basic";
    setEditingCardId(card.id);
    setCardType(type);
    if (type === "cloze") {
      const nextCloze = (card.clozeText ?? card.front ?? "")
        .replace(/\{\{blank\}\}/g, `[${card.back}]`)
        .replace(/\[\.\.\.\]/g, `[${card.back}]`);
      setClozeText(nextCloze);
      setFront("");
      setBack("");
    } else {
      setClozeText("");
      setFront(card.front ?? "");
      setBack(card.back ?? "");
    }
    setExplanation(card.explanation ?? "");
    setReference(card.reference ?? "");
    setPersonalNote(card.personalNote ?? "");
    const normalizedCategory = normalizeCardCategory(card.category);
    setCategory(normalizedCategory);
    setMemoryBehaviorTag(card.memoryBehaviorTag ?? "");
    setForgetabilityProbability(
      String(card.forgetabilityProbability ?? getAutoForgetabilityProbability(normalizedCategory, card.memoryBehaviorTag, builderConfig)),
    );
    const nextDiffTag = normalizeDifficultyTag(card.difficultyTag);
    const nextChalTag = normalizeChallengeTag(card.challengeTag);
    setDifficultyTag(nextDiffTag);
    setChallengeTag(nextChalTag);
    setDifficulty(String(card.difficulty ?? getAutoDifficultyLevel(nextDiffTag, nextChalTag, builderConfig)));
    setExamRelevanceTags(normalizeExamRelevanceTags(card.examRelevanceTags, builderConfig));
    setIsPyq(Boolean(card.isPyq));
    setPyqExam(normalizePyqExam(card.pyqExam));
    setPyqOtherExam(card.pyqOtherExam ?? "");
    setPyqMonth(normalizePyqMonth(card.pyqMonth));
    setPyqYear(card.pyqYear ? String(card.pyqYear) : "");
    setCaseStem(card.caseStem ?? "");
    setFlowchartData(card.cardData?.flowchart ?? { nodes: [], edges: [] });
    setTableData(card.cardData?.table ?? { columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" });
    setTableInputMode("manual");
    setImageFile(null);
    setImagePreviewUrl(card.imageUrl ?? "");
    setImageOcclusions(card.cardData?.image?.occlusions ?? []);
    setError("");
    setSuccess("");
    requestAnimationFrame(() => {
      builderPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function cancelEditingCard() {
    setEditingCardId(null);
    resetCardFields(false);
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
      : type === "table"
        ? editCardData.table ? { table: editCardData.table } : undefined
        : type === "image" && editCardData.image?.occlusions?.length
          ? { image: { occlusions: editCardData.image.occlusions } }
          : undefined;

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
        educatorTrackId: activeTrackId || undefined,
        ssSubject: activeSsSubject || undefined,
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

  const builderConfig = normalizeCardBuilderConfig(sopSettings.builderConfig);
  const visualStyle = builderConfig.visualStyle;
  const builderVisualVars = {
    "--card-font-family": getCardFontFamilyCss(visualStyle.fontFamily),
    "--card-q-size": `${visualStyle.questionFontSize}px`,
    "--card-a-size": `${visualStyle.answerFontSize}px`,
    "--card-exp-size": `${visualStyle.explanationFontSize}px`,
    "--card-media-size": `${visualStyle.richMediaFontSize}px`,
    "--card-line-height": String(visualStyle.lineHeight),
    "--card-media-frame-height": `${visualStyle.richMediaFrameHeight}px`,
  } as React.CSSProperties;

  function handleNormalizedPaste(
    event: React.ClipboardEvent<HTMLTextAreaElement>,
    currentValue: string,
    setter: (next: string) => void,
    maxLength?: number,
  ) {
    if (!visualStyle.normalizePastedText) return;
    const plain = event.clipboardData.getData("text/plain");
    if (!plain) return;
    event.preventDefault();
    const cleaned = sanitizePastedPlainText(plain);
    const el = event.currentTarget;
    const start = el.selectionStart ?? currentValue.length;
    const end = el.selectionEnd ?? currentValue.length;
    const merged = `${currentValue.slice(0, start)}${cleaned}${currentValue.slice(end)}`;
    setter(typeof maxLength === "number" ? merged.slice(0, maxLength) : merged);
  }

  const enabledCardTypeOptions = CARD_TYPE_OPTIONS.filter((option) => builderConfig.enabledCardTypes.includes(option.value));
  const cardTypeRules = normalizeCardTypeSopRules(builderConfig.cardTypeRules);
  const sopEnforcement = normalizeSopEnforcement(builderConfig.enforcement);
  const activeText = cardType === "cloze" ? clozeText : front;
  const hasSopQuestion = ["basic", "cloze", "image"].includes(cardType)
    || (front.trim().length > 0 && back.trim().length > 0);
  const sopIssues = hasSopQuestion
    ? checkSopGuidelinesDetailed(
        {
          cardType,
          front,
          back: cardType === "cloze" ? clozeAnswer : back,
          explanation,
          reference,
          clozeText,
          caseStem,
          imageOcclusions,
          table: tableData,
          flowchart: flowchartData,
          difficultyTag: difficultyTag || null,
        },
        sopSettings,
      )
    : [];
  const blockingSopErrors = sopIssues.filter((issue) => issue.severity === "error");

  function issuesFor(field: SopIssueField) {
    return sopIssues.filter((issue) => issue.field === field);
  }

  function renderFieldIssues(field: SopIssueField) {
    if (!showSopOnSubmit) return null;
    const list = issuesFor(field);
    if (list.length === 0) return null;
    return (
      <div
        role="status"
        style={{
          marginTop: 4,
          fontSize: 12,
          color: list.some((i) => i.severity === "error") ? "var(--red, #dc2626)" : "#b45309",
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        {list.map((issue, idx) => (
          <span key={`${issue.field}-${idx}`}>• {issue.message}</span>
        ))}
      </div>
    );
  }

  function handleSopTextChange(
    fieldKey: "front" | "back" | "explanation" | "clozeText" | "caseStem",
    prevValue: string,
    nextValue: string,
    setter: (v: string) => void,
  ) {
    if (!nextValue.trim()) {
      setManualCapOverride((cur) => (cur[fieldKey] ? { ...cur, [fieldKey]: false } : cur));
      setAutoCapApplied((cur) => (cur[fieldKey] ? { ...cur, [fieldKey]: false } : cur));
    } else if (
      (autoCapApplied[fieldKey] && /^[a-z]/.test(nextValue)) ||
      (prevValue.length > 0 &&
        nextValue.length > 0 &&
        prevValue[0] !== nextValue[0] &&
        prevValue[0].toLowerCase() === nextValue[0].toLowerCase() &&
        /^[a-z]/.test(nextValue))
    ) {
      setManualCapOverride((cur) => ({ ...cur, [fieldKey]: true }));
    }
    setter(nextValue);
  }

  function runAutoCorrectOnField(
    fieldKey: "front" | "back" | "explanation" | "clozeText" | "caseStem",
    value: string,
    setter: (next: string) => void,
    allowEndingPunctuation = true,
  ) {
    if (!value.trim()) return;
    if (!sopEnforcement.autoCorrectOnBlurOrSave) {
      if (sopSettings.requireCapitalizedStart && !manualCapOverride[fieldKey] && /^[a-z]/.test(value)) {
        const capOnly = value[0].toUpperCase() + value.slice(1);
        setter(capOnly);
        setAutoCapApplied((cur) => ({ ...cur, [fieldKey]: true }));
      }
      return;
    }
    const res = autoCorrectSopText(value, sopSettings, {
      allowEndingPunctuation,
      allowCapitalizeStart: !manualCapOverride[fieldKey],
    });
    if (res.text !== value) {
      setter(res.text);
      if (res.changes.includes("capitalized start")) {
        setAutoCapApplied((cur) => ({ ...cur, [fieldKey]: true }));
      }
      setAutoCorrectNotice(`Auto-corrected: ${res.changes.join(", ")}`);
    }
  }

  function runAutoCorrectAll() {
    const allChanges: string[] = [];
    const apply = (
      fieldKey: "front" | "back" | "explanation" | "clozeText" | "caseStem",
      val: string,
      setter: (v: string) => void,
      allowEnding = true,
    ) => {
      if (!val.trim()) return val;
      const res = autoCorrectSopText(val, sopSettings, {
        allowEndingPunctuation: allowEnding,
        allowCapitalizeStart: !manualCapOverride[fieldKey],
      });
      if (res.text !== val) {
        setter(res.text);
        allChanges.push(...res.changes);
      }
      return res.text;
    };
    apply("front", front, setFront, true);
    apply("back", back, setBack, false);
    apply("explanation", explanation, setExplanation, true);
    apply("clozeText", clozeText, setClozeText, true);
    apply("caseStem", caseStem, setCaseStem, true);
    if (allChanges.length > 0) {
      setAutoCorrectNotice(`Auto-corrected: ${[...new Set(allChanges)].join(", ")}`);
    } else {
      setAutoCorrectNotice("All fields already match formatting SOP.");
    }
  }

  async function createCard() {
    if (!deckId) return setError("Create or select a deck before adding cards.");
    if (loadingExistingCards) return setError("Wait for the deck's existing cards to finish loading.");
    setShowSopOnSubmit(true);
    const nextFront = sopEnforcement.autoCorrectOnBlurOrSave
      ? autoCorrectSopText(front, sopSettings, { allowCapitalizeStart: !manualCapOverride.front }).text
      : front;
    const nextBack = sopEnforcement.autoCorrectOnBlurOrSave
      ? autoCorrectSopText(back, sopSettings, { allowEndingPunctuation: false, allowCapitalizeStart: !manualCapOverride.back }).text
      : back;
    const nextExplanation = sopEnforcement.autoCorrectOnBlurOrSave
      ? autoCorrectSopText(explanation, sopSettings, { allowCapitalizeStart: !manualCapOverride.explanation }).text
      : explanation;
    const nextCloze = sopEnforcement.autoCorrectOnBlurOrSave
      ? autoCorrectSopText(clozeText, sopSettings, { allowCapitalizeStart: !manualCapOverride.clozeText }).text
      : clozeText;
    const nextCaseStem = sopEnforcement.autoCorrectOnBlurOrSave
      ? autoCorrectSopText(caseStem, sopSettings, { allowCapitalizeStart: !manualCapOverride.caseStem }).text
      : caseStem;
    if (nextFront !== front) setFront(nextFront);
    if (nextBack !== back) setBack(nextBack);
    if (nextExplanation !== explanation) setExplanation(nextExplanation);
    if (nextCloze !== clozeText) setClozeText(nextCloze);
    if (nextCaseStem !== caseStem) setCaseStem(nextCaseStem);

    if (["basic", "image"].includes(cardType) && (!nextFront.trim() || !nextBack.trim())) {
      return setError("Question and answer are required.");
    }
    if (cardType === "cloze" && typeof parsedCloze === "string") {
      return setError(parsedCloze);
    }
    if (cardType === "image" && !imageFile && !(editingCardId && imagePreviewUrl)) {
      return setError("Choose an image for this card.");
    }
    if (builderConfig.requireReference && !reference.trim()) {
      return setError("Reference is required by current SOP settings.");
    }
    if (builderConfig.requireExplanation && !nextExplanation.trim()) {
      return setError("Explanation is required by current SOP settings.");
    }
    if (builderConfig.requireDifficultyTag && !difficultyTag) {
      return setError("Difficulty tag is required by current SOP settings.");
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
    if (cardType === "case_stem" && (!nextCaseStem.trim() || !nextBack.trim())) {
      return setError("Case stem and answer are required.");
    }
    const postFixIssues = hasSopQuestion
      ? checkSopGuidelinesDetailed(
          {
            cardType,
            front: nextFront,
            back: cardType === "cloze" ? clozeAnswer : nextBack,
            explanation: nextExplanation,
            reference,
            clozeText: nextCloze,
            caseStem: nextCaseStem,
            imageOcclusions,
            table: tableData,
            flowchart: flowchartData,
            difficultyTag: difficultyTag || null,
          },
          sopSettings,
        )
      : [];
    const postFixBlockers = postFixIssues.filter((i) => i.severity === "error");
    if (sopEnforcement.mode === "block" && postFixBlockers.length > 0) {
      return setError(`Fix the following SOP issues before submitting: ${postFixBlockers.map((i) => i.message).join(" ")}`);
    }
    setSavingCard(true);
    setError("");
    setSuccess("");
    try {
      const nextCardData: CardTypeData | undefined = cardType === "flowchart"
        ? { flowchart: flowchartData }
        : cardType === "table"
          ? { table: tableData }
          : cardType === "image" && imageOcclusions.length > 0
            ? { image: { occlusions: imageOcclusions } }
            : undefined;

      if (editingCardId) {
        const updated = await api.updateContentCard(editingCardId, {
          cardType,
          front: cardType === "cloze" ? clozeText.trim() : front.trim(),
          clozeText: cardType === "cloze" ? clozeText.trim() : null,
          back: cardType === "cloze" ? clozeAnswer : back.trim(),
          explanation: explanation.trim() || null,
          reference: reference.trim() || null,
          memoryBehaviorTag: memoryBehaviorTag || null,
          examRelevanceTags,
          personalNote: personalNote.trim() || null,
          category,
          difficulty: Number(difficulty),
          difficultyTag: difficultyTag || null,
          challengeTag: challengeTag || null,
          forgetabilityProbability: Number(forgetabilityProbability),
          isPyq,
          pyqExam: isPyq ? (pyqExam || null) : null,
          pyqOtherExam: isPyq && pyqExam === "OTHER" ? (pyqOtherExam.trim() || null) : null,
          pyqMonth: isPyq && pyqExam === "INICET" ? (pyqMonth || null) : null,
          pyqYear: isPyq && pyqYear.trim() ? Number(pyqYear) : null,
          caseStem: cardType === "case_stem" ? caseStem.trim() : null,
          cardData: nextCardData ?? null,
        });
        let uploadError = "";
        if (cardType === "image" && imageFile) {
          try {
            const uploaded = await api.uploadContentCardImage(editingCardId, imageFile);
            updated.imageUrl = uploaded.imageUrl;
          } catch (e: any) {
            uploadError = e.message;
          }
        }
        setExistingCards((items) => items.map((item) => (item.id === editingCardId ? updated : item)));
        setEditingCardId(null);
        resetCardFields(false);
        if (uploadError) {
          setError(`Card updated, but its image could not be uploaded: ${uploadError}.`);
        } else {
          setSuccess("Card updated.");
        }
        return;
      }

      const card = await api.createContentCard(deckId, {
        front: cardType === "cloze" ? clozeText.trim() : front.trim(),
        back: cardType === "cloze" ? clozeAnswer : back.trim(),
        explanation: explanation.trim() || undefined,
        reference: reference.trim() || undefined,
        memoryBehaviorTag: memoryBehaviorTag || undefined,
        examRelevanceTags,
        personalNote: personalNote.trim() || undefined,
        difficulty: Number(difficulty),
        difficultyTag: difficultyTag || undefined,
        challengeTag: challengeTag || undefined,
        forgetabilityProbability: Number(forgetabilityProbability),
        isPyq,
        pyqExam: isPyq ? (pyqExam || undefined) : undefined,
        pyqOtherExam: isPyq && pyqExam === "OTHER" ? (pyqOtherExam.trim() || undefined) : undefined,
        pyqMonth: isPyq && pyqExam === "INICET" ? (pyqMonth || undefined) : undefined,
        pyqYear: isPyq && pyqYear.trim() ? Number(pyqYear) : undefined,
        cardType,
        category,
        clozeText: cardType === "cloze" ? clozeText.trim() : undefined,
        caseStem: cardType === "case_stem" ? caseStem.trim() : undefined,
        cardData: nextCardData,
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
      resetCardFields(keepClassificationOnAdd);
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
              onClick={() => {
                if (flow === "cards" && returnTo) {
                  navigate(returnTo);
                } else {
                  setFlow(flow === "cards" ? "existing-deck" : "choose");
                }
              }}
              style={{ ...backButton, padding: "6px 10px", fontSize: 18, lineHeight: 1 }}
              aria-label={flow === "cards" && returnTo ? "Back to previous tab" : flow === "cards" ? "Back to existing decks" : "Back"}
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
                    role="button"
                    tabIndex={0}
                    style={{ padding: "10px 12px", border: `1px solid ${dragOverCardId === card.id ? "var(--accent)" : "var(--border)"}`, borderRadius: 8, background: "var(--bg-card-hover)", opacity: draggingCardId === card.id ? 0.55 : 1, cursor: "pointer" }}
                  >
                    <div style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr) minmax(0, 1fr) auto", gap: 10, alignItems: "start" }}>
                      <strong style={{ color: "var(--text-tertiary)" }}>{index + 1}.</strong>
                      <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{card.front}</div>
                      <div style={{ color: "var(--text-secondary)", fontSize: 14, overflowWrap: "anywhere" }}>{card.back}</div>
                      <div onClick={(event) => event.stopPropagation()} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <button onClick={() => startEditingCard(card)} style={backButton} aria-label={`Edit card ${index + 1}`}>{editingCardId === card.id ? "Editing" : "Edit"}</button>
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
                  </article>
                ))}
                </div>
              )}
            </details>
          )}
          <section
            ref={builderPanelRef}
            className="card create-card-panel"
            style={builderVisualVars}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && deckId && !savingCard && !loadingExistingCards) {
                event.preventDefault();
                void createCard();
              }
            }}
          >
          {editingCardId && (
            <div
              data-testid="editing-card-banner"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 14,
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid var(--accent)",
                background: "var(--accent-subtle)",
              }}
            >
              <strong style={{ fontSize: 13.5, color: "var(--accent-hover)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {(() => {
                  const activeCard = existingCards.find((c) => c.id === editingCardId);
                  const rawLabel = (activeCard?.front || activeCard?.clozeText || activeCard?.caseStem || "").trim();
                  if (!rawLabel) return "Editing card";
                  const shortLabel = rawLabel.length > 90 ? `${rawLabel.slice(0, 87)}…` : rawLabel;
                  return `Editing: “${shortLabel}”`;
                })()}
              </strong>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <button type="button" onClick={cancelEditingCard} disabled={savingCard} style={{ ...backButton, padding: "5px 10px", fontSize: 12 }}>
                  Cancel edit
                </button>
                <button
                  type="button"
                  onClick={createCard}
                  disabled={!deckId || savingCard || loadingExistingCards}
                  style={{
                    background: "var(--accent)",
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    padding: "5px 12px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {savingCard ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>
          )}
          {showSopOnSubmit && sopIssues.length > 0 && (
            <div className="create-card-warning">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <strong>SOP check ({sopEnforcement.mode === "warn" ? "warnings" : "required"})</strong>
                <button type="button" className="create-card-inline-tool" onClick={runAutoCorrectAll}>
                  Auto-fix formatting
                </button>
              </div>
              <ul style={{ margin: "6px 0 0 18px" }}>
                {sopIssues.map((issue, idx) => (
                  <li key={`${issue.field}-${idx}`}>
                    <strong style={{ textTransform: "capitalize" }}>{issue.field}:</strong> {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="card-builder-layout">
            <section className="card-builder-content">
          <div className="create-card-type">
            <div className="form-group create-card-field">
              <label>Card type</label>
              <div className="card-type-pills" role="radiogroup" aria-label="Card type">
                {enabledCardTypeOptions.map((option) => {
                  const Icon = option.value === "cloze" ? Braces
                    : option.value === "image" ? ImageIcon
                    : option.value === "flowchart" ? GitFork
                    : option.value === "table" ? Table2
                    : option.value === "case_stem" ? FileText
                    : MessageSquare;
                  const active = cardType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`card-type-pill${active ? " is-active" : ""}`}
                      onClick={() => setCardType(option.value as CardType)}
                      disabled={!deckId}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {cardType === "basic" && (
            <div className="form-group create-card-field">
              <label>Question *</label>
              <div className="create-card-field-stack">
                <textarea className="create-card-input create-card-textarea create-card-q-text" value={front} maxLength={sopSettings.questionMaxChars} onChange={(e) => handleSopTextChange("front", front, e.target.value, setFront)} onBlur={() => runAutoCorrectOnField("front", front, setFront, true)} onPaste={(e) => handleNormalizedPaste(e, front, setFront, sopSettings.questionMaxChars)} disabled={!deckId} placeholder="Ask one clear, single-concept question" />
                <div className="create-card-field-meta">
                  <span className={`create-card-char-count${front.length >= sopSettings.questionMaxChars ? " is-limit" : ""}`}>{front.length}/{sopSettings.questionMaxChars}</span>
                </div>
                {renderFieldIssues("question")}
                {(() => {
                  if (!builderConfig.enableDuplicateWarning) return null;
                  const matches = findSimilarQuestions(front, [
                    ...existingCards.map((c) => ({ id: c.id, front: c.front, deckTitle: "Current deck" })),
                    ...scopeQuestions.filter((q) => !existingCards.some((c) => c.id === q.id)),
                  ], editingCardId);
                  if (matches.length === 0) return null;
                  return (
                    <div className="duplicate-warning-box" role="status" data-testid="duplicate-question-warning">
                      <strong>Similar card{matches.length > 1 ? "s" : ""} found in this topic:</strong>
                      <ul>
                        {matches.map((match) => (
                          <li key={match.id}>
                            <span>“{match.front}”</span>
                            {match.deckTitle && <small> ({match.deckTitle})</small>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
          {cardType === "cloze" && (
            <div className="form-group create-card-field">
              <label>Cloze text * <span className="create-card-hint">(put hidden answer in [brackets])</span></label>
              <div className="create-card-field-stack">
                <textarea ref={clozeInputRef} className="create-card-input create-card-textarea create-card-q-text" value={clozeText} maxLength={sopSettings.questionMaxChars} onChange={(e) => handleSopTextChange("clozeText", clozeText, e.target.value, setClozeText)} onBlur={() => runAutoCorrectOnField("clozeText", clozeText, setClozeText, true)} onPaste={(e) => handleNormalizedPaste(e, clozeText, setClozeText, sopSettings.questionMaxChars)} disabled={!deckId} placeholder="Red blood cells carry [oxygen]." />
                <div className="create-card-field-meta">
                  <button type="button" className="create-card-inline-tool" onClick={wrapClozeSelection} disabled={!deckId}>+ [blank]</button>
                  <span className={`create-card-char-count${clozeText.length >= sopSettings.questionMaxChars ? " is-limit" : ""}`}>{clozeText.length}/{sopSettings.questionMaxChars}</span>
                </div>
                {renderFieldIssues("question")}
                {clozeText.trim() && typeof parsedCloze === "object" && <div className="create-card-hint create-card-preview">Preview: {previewCloze(clozeText)}</div>}
              </div>
            </div>
          )}
          {cardType === "image" && (
            <>
              <div className="form-group create-card-field create-card-rich-field">
                <label htmlFor="card-image">Card image *</label>
                <input
                  id="card-image"
                  className="create-card-input"
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  disabled={!deckId}
                  onChange={(event) => {
                    chooseImage(event.currentTarget.files?.[0] ?? null);
                    setImageOcclusions([]);
                  }}
                />
                {imagePreviewUrl && (
                  <div className="unified-media-frame" data-testid="unified-media-frame">
                    {builderConfig.enableImageOcclusion ? (
                      <ImageOcclusionEditor
                        imageUrl={imagePreviewUrl}
                        occlusions={imageOcclusions}
                        onChange={setImageOcclusions}
                        disabled={!deckId}
                      />
                    ) : (
                      <img className="rich-card-image-preview" src={imagePreviewUrl} alt="Selected card preview" />
                    )}
                  </div>
                )}
                {renderFieldIssues("media")}
              </div>
              <div className="form-group create-card-field">
                <label>Question *</label>
                <div className="create-card-field-stack">
                  <textarea className="create-card-input create-card-textarea create-card-q-text" value={front} maxLength={sopSettings.questionMaxChars} onChange={(e) => handleSopTextChange("front", front, e.target.value, setFront)} onBlur={() => runAutoCorrectOnField("front", front, setFront, true)} onPaste={(e) => handleNormalizedPaste(e, front, setFront, sopSettings.questionMaxChars)} disabled={!deckId} placeholder="Ask one clear question about the image" />
                  {renderFieldIssues("question")}
                </div>
              </div>
            </>
          )}
          {cardType === "flowchart" && (
            <>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Question or prompt <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={front} onChange={(event) => setFront(event.target.value)} disabled={!deckId} placeholder="Optional context for this flowchart" /></div>
              <div className="form-group create-card-field create-card-rich-field">
                <label>Flowchart *</label>
                <div className="unified-media-frame" data-testid="unified-media-frame">
                  <FlowchartEditor value={flowchartData} onChange={setFlowchartData} disabled={!deckId} />
                </div>
              </div>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Answer note <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={back} onChange={(event) => setBack(event.target.value)} disabled={!deckId} placeholder="Optional explanation shown after revealing the hidden details" /></div>
            </>
          )}
          {cardType === "table" && (
            <>
              <div className="form-group create-card-field"><label className="create-card-optional-label">Question or prompt <span className="create-card-hint create-card-optional-hint">(optional)</span></label><textarea className="create-card-input create-card-explanation" value={front} onChange={(event) => setFront(event.target.value)} disabled={!deckId} placeholder="Optional question about the table" /></div>
              <div className="form-group create-card-field create-card-rich-field">
                <div className="table-field-header">
                  <label>Table *</label>
                  <div className="rich-card-mode-switch" role="group" aria-label="Table creation method">
                    <button type="button" className={tableInputMode === "manual" ? "selected" : ""} onClick={() => { setTableInputMode("manual"); setTableData((data) => ({ ...data, source: "manual" })); }} disabled={!deckId}>Build table</button>
                    <button type="button" className={tableInputMode === "ocr" ? "selected" : ""} onClick={() => setTableInputMode("ocr")} disabled={!deckId}>Import from image</button>
                  </div>
                </div>
                {tableInputMode === "ocr" && (
                  <div className="table-ocr-upload">
                    <label htmlFor="table-image">Upload a table image</label>
                    <input id="table-image" className="create-card-input" type="file" accept="image/*" disabled={!deckId || tableOcrProgress !== null} onChange={(event) => void importTableImage(event.currentTarget.files?.[0] ?? null)} />
                    {tableOcrProgress !== null && <span>Reading table on this device… {tableOcrProgress}%</span>}
                  </div>
                )}
                <div className="unified-media-frame" data-testid="unified-media-frame">
                  <TableEditor value={tableData} onChange={setTableData} normalizePastedText={visualStyle.normalizePastedText} disabled={!deckId} />
                </div>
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
            <div className="form-group create-card-field">
              <label>Answer *</label>
              <div className="create-card-field-stack">
                <textarea className="create-card-input create-card-textarea create-card-a-text" value={back} maxLength={sopSettings.answerMaxChars} onChange={(e) => handleSopTextChange("back", back, e.target.value, setBack)} onBlur={() => runAutoCorrectOnField("back", back, setBack, false)} onPaste={(e) => handleNormalizedPaste(e, back, setBack, sopSettings.answerMaxChars)} disabled={!deckId} placeholder="Provide a complete but concise answer" />
                <div className="create-card-field-meta">
                  <span className={`create-card-char-count${back.length >= sopSettings.answerMaxChars ? " is-limit" : ""}`}>{back.length}/{sopSettings.answerMaxChars}</span>
                </div>
                {renderFieldIssues("answer")}
              </div>
            </div>
          ) : cardType === "cloze" ? (
            <div className="form-group create-card-field"><label>Answer (from brackets)</label><input className="create-card-input" value={clozeAnswer} readOnly disabled={!deckId || !clozeAnswer} placeholder="The bracketed text becomes the answer" /></div>
          ) : null}
          <div className="form-group create-card-field create-card-metadata-field">
            <label className="create-card-optional-label">Explanation <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
            <div className="create-card-field-stack">
              <textarea className="create-card-input create-card-explanation create-card-exp-text" value={explanation} maxLength={sopSettings.explanationMaxChars} onChange={(e) => handleSopTextChange("explanation", explanation, e.target.value, setExplanation)} onBlur={() => runAutoCorrectOnField("explanation", explanation, setExplanation, true)} onPaste={(e) => handleNormalizedPaste(e, explanation, setExplanation, sopSettings.explanationMaxChars)} disabled={!deckId} placeholder="Add context that helps explain why the answer is correct" />
              {explanation.length > 0 && (
                <div className="create-card-field-meta">
                  <span className={`create-card-char-count${explanation.length >= sopSettings.explanationMaxChars ? " is-limit" : ""}`}>{explanation.length}/{sopSettings.explanationMaxChars}</span>
                </div>
              )}
              {renderFieldIssues("explanation")}
            </div>
          </div>
          <div className="form-group create-card-field create-card-metadata-field">
            <label htmlFor="card-reference" className="create-card-optional-label">Reference <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
            <div className="create-card-field-stack">
              <input id="card-reference" className="create-card-input" value={reference} maxLength={2000} onChange={(e) => setReference(e.target.value)} disabled={!deckId} placeholder="URL, textbook, or citation" />
              {renderFieldIssues("reference")}
            </div>
          </div>
          <div className="form-group create-card-field create-card-metadata-field">
            <label>PYT</label>
            <PyqSelector
              idPrefix="create"
              isPyq={isPyq}
              pyqExam={pyqExam}
              pyqOtherExam={pyqOtherExam}
              pyqMonth={pyqMonth}
              pyqYear={pyqYear}
              onTogglePyq={(next) => {
                setIsPyq(next);
                if (!next) {
                  setPyqExam("");
                  setPyqOtherExam("");
                  setPyqMonth("");
                  setPyqYear("");
                }
              }}
              onExamChange={setPyqExam}
              onOtherExamChange={setPyqOtherExam}
              onMonthChange={setPyqMonth}
              onYearChange={setPyqYear}
              examOptions={builderConfig.pyqExams}
              minYear={builderConfig.pyqMinYear}
              disabled={!deckId}
            />
          </div>
          <div className="create-card-note">
            <div className="form-group create-card-field"><label htmlFor="creator-note">Internal note</label><textarea id="creator-note" className="create-card-input create-card-explanation" value={personalNote} onChange={(e) => setPersonalNote(e.target.value)} disabled={!deckId} placeholder="Add an internal note" /></div>
          </div>

            </section>
            <aside className="card-builder-details">
              <div className="card-builder-column-heading">
                <h3>Classification</h3>
              </div>
          <div className="create-card-taxonomy-grid">
            <div className="form-group create-card-field">
              <label id="cognitive-tag-label">Cognitive Tag</label>
              <CognitiveTagDropdown
                value={category}
                onChange={(nextTag) => {
                  setCategory(nextTag);
                  setForgetabilityProbability(String(getAutoForgetabilityProbability(nextTag, memoryBehaviorTag, builderConfig)));
                }}
                options={builderConfig.cognitiveTags}
                labelId="cognitive-tag-label"
                disabled={!deckId}
              />
            </div>
            <div className="form-group create-card-field">
              <label id="memory-behavior-tags-label">Memory-Behavior Tags</label>
              <MemoryBehaviorTagDropdown
                value={memoryBehaviorTag}
                onChange={(nextTag) => {
                  setMemoryBehaviorTag(nextTag);
                  setForgetabilityProbability(String(getAutoForgetabilityProbability(category, nextTag, builderConfig)));
                }}
                options={builderConfig.memoryBehaviorTags}
                labelId="memory-behavior-tags-label"
                disabled={!deckId}
              />
            </div>
            <div className="form-group create-card-field">
              <label>Forgetability Probability <span className="create-card-hint">(auto)</span></label>
              <div className="difficulty-pills" role="radiogroup" aria-label="Forgetability Probability">
                {[0, 1, 2, 3, 4].map((n) => {
                  const active = forgetabilityProbability === String(n);
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`difficulty-pill${active ? " is-active" : ""}`}
                      onClick={() => setForgetabilityProbability(String(n))}
                      disabled={!deckId}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="form-group create-card-field">
              <label id="difficulty-tags-label">Difficulty Tags</label>
              <DifficultyTagDropdown
                value={difficultyTag}
                onChange={(nextTag) => {
                  setDifficultyTag(nextTag);
                  setDifficulty(String(getAutoDifficultyLevel(nextTag, challengeTag, builderConfig)));
                }}
                options={builderConfig.difficultyTags}
                labelId="difficulty-tags-label"
                disabled={!deckId}
              />
            </div>
            <div className="form-group create-card-field">
              <label id="challenge-tags-label">Challenge Tags</label>
              <ChallengeTagDropdown
                value={challengeTag}
                onChange={(nextTag) => {
                  setChallengeTag(nextTag);
                  setDifficulty(String(getAutoDifficultyLevel(difficultyTag, nextTag, builderConfig)));
                }}
                options={builderConfig.challengeTags}
                labelId="challenge-tags-label"
                disabled={!deckId}
              />
            </div>
            <div className="form-group create-card-field">
              <label>Difficulty <span className="create-card-hint">(auto)</span></label>
              <div className="difficulty-pills" role="radiogroup" aria-label="Difficulty">
                {[0, 1, 2, 3, 4].map((n) => {
                  const active = difficulty === String(n);
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`difficulty-pill${active ? " is-active" : ""}`}
                      onClick={() => setDifficulty(String(n))}
                      disabled={!deckId}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="form-group create-card-field is-stacked">
              <div className="exam-relevance-header">
                <label id="exam-relevance-tags-label">Exam Relevance Tags</label>
                <span className="create-card-hint">Select all that apply</span>
              </div>
              <ExamRelevanceTagChecklist
                value={examRelevanceTags}
                onChange={setExamRelevanceTags}
                options={builderConfig.examRelevanceTags}
                labelId="exam-relevance-tags-label"
                disabled={!deckId}
              />
            </div>
            <RepeatProbabilityPreview
              breakdown={calculateRepeatProbability({
                isPyq,
                pyqExam: pyqExam || null,
                pyqOtherExam: pyqOtherExam || null,
                pyqMonth: pyqMonth || null,
                pyqYear: pyqYear ? Number(pyqYear) : null,
                examRelevanceTags,
                category,
                challengeTag: challengeTag || null,
                difficultyTag: difficultyTag || null,
                scopePyqCards: [...existingCards, ...crossDeckPyqCards],
                builderConfig,
              })}
            />
          </div>
            </aside>
          </div>
          <div className="create-card-footer">
            <div className="create-card-footer-left">
              <span>* Required</span>
              {!editingCardId && (
                <label className="create-card-keep-tags">
                  <input
                    type="checkbox"
                    checked={keepClassificationOnAdd}
                    onChange={(e) => setKeepClassificationOnAdd(e.target.checked)}
                    disabled={!deckId}
                  />
                  <span>Keep tags for next card</span>
                </label>
              )}
              {autoCorrectNotice && (
                <span style={{ fontSize: 12, color: "var(--accent)" }} data-testid="sop-autocorrect-notice">{autoCorrectNotice}</span>
              )}
              {showSopOnSubmit && sopIssues.length > 0 && (
                <span
                  style={{ fontSize: 12, fontWeight: 600, color: blockingSopErrors.length > 0 ? "var(--red, #dc2626)" : "#b45309" }}
                  data-testid="sop-issue-summary"
                >
                  {sopIssues.length} SOP {sopIssues.length === 1 ? "issue" : "issues"} ({sopEnforcement.mode === "warn" ? "warning" : "required"})
                </span>
              )}
            </div>
            <div className="create-card-footer-actions">
              {editingCardId && (
                <button type="button" className="card-preview-open" onClick={cancelEditingCard} disabled={savingCard}>Cancel edit</button>
              )}
              <button type="button" className="card-preview-open" onClick={runAutoCorrectAll} disabled={!deckId} data-testid="sop-autofix-btn">Auto-fix SOP</button>
              <button type="button" className="card-preview-open" onClick={() => setCardPreviewOpen(true)} disabled={!deckId}>Preview</button>
              <button className="create-card-submit" onClick={createCard} disabled={!deckId || savingCard || loadingExistingCards}>
                {loadingExistingCards
                  ? "Loading cards..."
                  : savingCard
                    ? (editingCardId ? "Saving..." : "Adding card...")
                    : (editingCardId ? "Save changes" : "Add card")}
                {!loadingExistingCards && !savingCard && <span className="create-card-shortcut">⌘⏎</span>}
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
          imageOcclusions={imageOcclusions}
          defaultImageRevealMode={cardTypeRules.imageDefaultRevealMode}
          flowchart={flowchartData}
          table={tableData}
          visualStyle={visualStyle}
          onClose={() => setCardPreviewOpen(false)}
        />
      )}
    </div>
  );
}
