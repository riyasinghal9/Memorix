export type SubscriptionTier = "FREE" | "STARTER" | "PRO";

export type UserDTO = {
  id: string;
  email: string;
  displayName: string | null;
  tier: SubscriptionTier;
};

export type AuthLoginRequest = { email: string; password: string };
export type AuthRegisterRequest = {
  email: string;
  password: string;
  displayName?: string;
};
export type AuthResponse = { token: string; user: UserDTO };

export type DeckDTO = {
  id: string;
  title: string;
  description: string | null;
  tierRequired: SubscriptionTier;
  isPublicCatalog: boolean;
  ownerUserId: string | null; // null => catalog deck created by the startup
};

export const COGNITIVE_TAGS = [
  { value: "factual", label: "Factual", description: "Direct recall of facts, names, values or associations." },
  { value: "conceptual", label: "Conceptual", description: "Understanding of concepts and principles." },
  { value: "mechanism-based", label: "Mechanism Based", description: "How or why something happens." },
  { value: "comparative", label: "Comparative", description: "Differences and similarities between concepts." },
  { value: "application-based", label: "Application Based", description: "Applying knowledge to clinical cases, diagnosis or management." },
  { value: "image-based", label: "Image Based", description: "Interpretation or identification using images." },
] as const;

export type CardCategory = (typeof COGNITIVE_TAGS)[number]["value"];
export type CognitiveTag = CardCategory;

export const COGNITIVE_TAG_FORGETABILITY: Record<CardCategory, number> = {
  factual: 3,
  conceptual: 1,
  "mechanism-based": 2,
  comparative: 2,
  "application-based": 1,
  "image-based": 2,
};

export function getDefaultForgetabilityForCognitiveTag(value?: string | null): number {
  const normalized = normalizeCardCategory(value);
  return COGNITIVE_TAG_FORGETABILITY[normalized];
}

export const DIFFICULTY_TAGS = [
  { value: "easy", label: "Easy" },
  { value: "moderate", label: "Moderate" },
  { value: "hard", label: "Hard" },
  { value: "very-hard-rare", label: "Very Hard/ Rare Ques." },
] as const;

export type DifficultyTag = (typeof DIFFICULTY_TAGS)[number]["value"];

export const DIFFICULTY_TAG_LEVEL: Record<DifficultyTag, number> = {
  easy: 1,
  moderate: 2,
  hard: 3,
  "very-hard-rare": 4,
};

export function getDefaultDifficultyForTag(value?: string | null): number | null {
  const normalized = normalizeDifficultyTag(value);
  return normalized ? DIFFICULTY_TAG_LEVEL[normalized] : null;
}

export function normalizeDifficultyTag(value?: string | null): DifficultyTag | "" {
  return DIFFICULTY_TAGS.find((tag) => tag.value === value)?.value ?? "";
}

export function getDifficultyTagLabel(value?: string | null): string {
  if (!value) return "";
  return DIFFICULTY_TAGS.find((tag) => tag.value === value)?.label ?? value;
}

export const CHALLENGE_TAGS = [
  { value: "trap-prone", label: "Trap Prone", description: "Commonly confused or mistaken information." },
  { value: "multistep", label: "Multistep", description: "Requires multiple reasoning steps." },
  { value: "integrated", label: "Integrated", description: "Connects concepts from different topics or systems." },
  { value: "memory-heavy", label: "Memory Heavy", description: "Requires memorising specific details, numbers, names or lists." },
] as const;

export type ChallengeTag = (typeof CHALLENGE_TAGS)[number]["value"];

export function normalizeChallengeTag(value?: string | null): ChallengeTag | "" {
  return CHALLENGE_TAGS.find((tag) => tag.value === value)?.value ?? "";
}

export const CHALLENGE_TAG_DIFFICULTY_DELTA: Record<ChallengeTag, number> = {
  "memory-heavy": 0,
  "trap-prone": 1,
  multistep: 1,
  integrated: 1,
};

export function getAutoDifficultyLevel(
  difficultyTag?: string | null,
  challengeTag?: string | null,
  config?: CardBuilderConfig | null,
): number {
  const activeConfig = config ?? DEFAULT_CARD_BUILDER_CONFIG;
  const diffItem = activeConfig.difficultyTags.find((tag) => tag.value === difficultyTag);
  const baseline = diffItem ? diffItem.defaultDifficulty : (getDefaultDifficultyForTag(difficultyTag) ?? 2);

  if (!challengeTag) return baseline;
  const chalItem = activeConfig.challengeTags.find((tag) => tag.value === challengeTag);
  if (!chalItem) return baseline;

  return Math.max(0, Math.min(4, baseline + chalItem.difficultyDelta));
}

export function getChallengeTagLabel(value?: string | null): string {
  if (!value) return "";
  return CHALLENGE_TAGS.find((tag) => tag.value === value)?.label ?? value;
}

export const PYQ_EXAM_OPTIONS = [
  { value: "NEET_PG", label: "NEET PG" },
  { value: "INICET", label: "INICET" },
  { value: "FMGE", label: "FMGE" },
  { value: "UPSC_CMS", label: "UPSC CMS" },
  { value: "OTHER", label: "Other" },
] as const;

export type PyqExam = (typeof PYQ_EXAM_OPTIONS)[number]["value"];

export const PYQ_MONTH_OPTIONS = [
  { value: "MAY", label: "May" },
  { value: "NOVEMBER", label: "November" },
] as const;

export type PyqMonth = (typeof PYQ_MONTH_OPTIONS)[number]["value"];

export function normalizePyqExam(value?: string | null): PyqExam | "" {
  return PYQ_EXAM_OPTIONS.find((exam) => exam.value === value)?.value ?? "";
}

export function normalizePyqMonth(value?: string | null): PyqMonth | "" {
  return PYQ_MONTH_OPTIONS.find((month) => month.value === value)?.value ?? "";
}

export function formatPyqSummary(
  isPyq?: boolean | null,
  pyqExam?: string | null,
  pyqOtherExam?: string | null,
  pyqYear?: number | null,
  pyqMonth?: string | null,
): string {
  if (!isPyq) return "";
  const examLabel = pyqExam === "OTHER"
    ? (pyqOtherExam?.trim() || "Other")
    : (PYQ_EXAM_OPTIONS.find((exam) => exam.value === pyqExam)?.label ?? "PYT");
  const monthLabel = pyqExam === "INICET"
    ? (PYQ_MONTH_OPTIONS.find((m) => m.value === pyqMonth)?.label ?? "")
    : "";
  return [examLabel, monthLabel, pyqYear ? String(pyqYear) : ""].filter(Boolean).join(" ");
}

export function normalizeCardCategory(value?: string | null): CardCategory {
  return COGNITIVE_TAGS.find((tag) => tag.value === value)?.value ?? "factual";
}

export function getCognitiveTagLabel(value?: string | null): string {
  if (!value) return "Factual";
  return COGNITIVE_TAGS.find((tag) => tag.value === value)?.label ?? value.charAt(0).toUpperCase() + value.slice(1);
}
export const CARD_TYPE_OPTIONS = [
  { value: "basic", label: "Basic Q&A" },
  { value: "cloze", label: "Cloze" },
  { value: "image", label: "Image" },
  { value: "flowchart", label: "Flowchart" },
  { value: "table", label: "Table" },
  { value: "case_stem", label: "Case Stem" },
] as const;
export type CardType = (typeof CARD_TYPE_OPTIONS)[number]["value"];

export type FlowchartNode = {
  id: string;
  label: string;
  hideWholeNode: boolean;
  kind?: "process" | "decision";
};

export type FlowchartEdge = {
  fromNodeId: string;
  toNodeId: string;
  label?: string;
};

export type FlowchartCardData = {
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
};

export type TableCardData = {
  columns: string[];
  rows: string[][];
  source: "manual" | "ocr";
  merges?: TableCellMerge[];
};

export type TableCellMerge = {
  /** Grid row 0 is the column-heading row. */
  rowIndex: number;
  columnIndex: number;
  rowSpan: number;
  columnSpan: number;
};

export type ImageOcclusionBox = {
  id: string;
  /** Normalized coordinates (0..100%) relative to image dimensions. */
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
};

export type ImageCardData = {
  occlusions?: ImageOcclusionBox[];
};

export type CardTypeData = {
  flowchart?: FlowchartCardData;
  table?: TableCardData;
  image?: ImageCardData;
};

export type CardDTO = {
  id: string;
  deckId: string;
  front: string;
  back: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  cardType?: CardType;
  category?: CardCategory;
  clozeText?: string | null;
  caseStem?: string | null;
  cardData?: CardTypeData | null;
};

export const MEMORY_BEHAVIOR_TAGS = [
  { value: "easy-to-forget", label: "Easy to Forget", description: "Information that is difficult to retain." },
  { value: "quick-to-fade", label: "Quick to Fade", description: "Information that tends to be forgotten quickly." },
  { value: "easy-to-remember", label: "Easy to Remember", description: "Concepts that are naturally easier to retain." },
  { value: "common-mistakes", label: "Common Mistakes", description: "Information students frequently get wrong." },
  { value: "easily-confused", label: "Easily Confused", description: "Similar concepts that students often mix up." },
  { value: "hard-under-pressure", label: "Hard Under Pressure", description: "Information difficult to recall during stressful situations." },
  { value: "often-forgotten", label: "Often Forgotten", description: "Concepts that students repeatedly fail to recall." },
  { value: "volatile", label: "Volatile", description: "Information that may change with new guidelines or updates." },
] as const;

export type MemoryBehaviorTag = (typeof MEMORY_BEHAVIOR_TAGS)[number]["value"];

export const MEMORY_BEHAVIOR_FORGETABILITY_DELTA: Record<MemoryBehaviorTag, number> = {
  "easy-to-remember": -1,
  volatile: 0,
  "hard-under-pressure": 0,
  "common-mistakes": 1,
  "easily-confused": 1,
  "quick-to-fade": 1,
  "easy-to-forget": 2,
  "often-forgotten": 2,
};

export function getAutoForgetabilityProbability(
  cognitiveTag?: string | null,
  memoryBehaviorTag?: string | null,
  config?: CardBuilderConfig | null,
): number {
  const activeConfig = config ?? DEFAULT_CARD_BUILDER_CONFIG;
  const cogItem = activeConfig.cognitiveTags.find((tag) => tag.value === cognitiveTag);
  const baseline = cogItem ? cogItem.defaultForgetability : getDefaultForgetabilityForCognitiveTag(cognitiveTag);

  if (!memoryBehaviorTag) return baseline;
  const memItem = activeConfig.memoryBehaviorTags.find((tag) => tag.value === memoryBehaviorTag);
  if (!memItem) return baseline;

  return Math.max(0, Math.min(4, baseline + memItem.forgetabilityDelta));
}

export const EXAM_RELEVANCE_TAGS = [
  { value: "most-common", label: "Most Common" },
  { value: "first-line", label: "First-Line" },
  { value: "drug-of-choice", label: "Drug of Choice" },
  { value: "gold-standard", label: "Gold Standard" },
  { value: "risk-factor", label: "Risk Factor" },
  { value: "investigation-of-choice", label: "Investigation of Choice" },
  { value: "diagnostic-criteria", label: "Diagnostic Criteria" },
  { value: "contraindication", label: "Contraindication" },
  { value: "side-effect", label: "Side Effect" },
  { value: "complication", label: "Complication" },
  { value: "pathognomonic", label: "Pathognomonic" },
  { value: "cut-off-value", label: "Cut-Off Value" },
  { value: "classification", label: "Classification" },
  { value: "hallmark-feature", label: "Hallmark Feature" },
  { value: "mechanism-of-action", label: "Mechanism of Action" },
] as const;

export type ExamRelevanceTag = (typeof EXAM_RELEVANCE_TAGS)[number]["value"];

export function normalizeExamRelevanceTags(values?: readonly string[] | null, config?: CardBuilderConfig | null): string[] {
  if (!Array.isArray(values)) return [];
  const allowed = config?.examRelevanceTags ?? EXAM_RELEVANCE_TAGS;
  return values.filter((value): value is string =>
    typeof value === "string" && allowed.some((tag) => tag.value === value)
  );
}

export function getExamRelevanceTagLabels(values?: readonly string[] | null, config?: CardBuilderConfig | null): string[] {
  const source = config?.examRelevanceTags ?? EXAM_RELEVANCE_TAGS;
  return normalizeExamRelevanceTags(values, config).map(
    (value) => source.find((tag) => tag.value === value)?.label ?? value
  );
}

export type CognitiveTagConfigItem = {
  value: string;
  label: string;
  description: string;
  defaultForgetability: number;
};

export type MemoryBehaviorTagConfigItem = {
  value: string;
  label: string;
  description: string;
  forgetabilityDelta: number;
};

export type DifficultyTagConfigItem = {
  value: string;
  label: string;
  defaultDifficulty: number;
};

export type ChallengeTagConfigItem = {
  value: string;
  label: string;
  description: string;
  difficultyDelta: number;
};

export type ExamRelevanceTagConfigItem = {
  value: string;
  label: string;
  repeatWeight: number;
};

export type PyqExamConfigItem = {
  value: string;
  label: string;
  hasMonths?: boolean;
};

export const CARD_FONT_FAMILIES = [
  { value: "system-sans", label: "System Sans", css: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  { value: "inter", label: "Inter", css: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" },
  { value: "serif", label: "Georgia / Serif", css: "Georgia, 'Times New Roman', serif" },
  { value: "mono", label: "Monospace", css: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" },
] as const;

export type CardFontFamily = (typeof CARD_FONT_FAMILIES)[number]["value"];

export type CardVisualStyleConfig = {
  fontFamily: CardFontFamily;
  questionFontSize: number;
  answerFontSize: number;
  explanationFontSize: number;
  richMediaFontSize: number;
  lineHeight: number;
  richMediaFrameHeight: number;
  normalizePastedText: boolean;
};

export const DEFAULT_CARD_VISUAL_STYLE: CardVisualStyleConfig = {
  fontFamily: "system-sans",
  questionFontSize: 16,
  answerFontSize: 15,
  explanationFontSize: 13,
  richMediaFontSize: 12,
  lineHeight: 1.45,
  richMediaFrameHeight: 320,
  normalizePastedText: true,
};

export function getCardFontFamilyCss(family?: string | null): string {
  return CARD_FONT_FAMILIES.find((item) => item.value === family)?.css ?? CARD_FONT_FAMILIES[0].css;
}

export function sanitizePastedPlainText(raw: string): string {
  return raw
    .replace(/\u00a0/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n");
}

export type ImageRevealMode = "single" | "all";

export type CardTypeSopRules = {
  imageMaxMasks: number;
  imageRequireAtLeastOneMask: boolean;
  imageDefaultRevealMode: ImageRevealMode;
  clozeMaxBlanks: number;
  tableMaxRows: number;
  tableMaxCols: number;
  flowchartMaxNodes: number;
  caseStemMaxChars: number;
};

export const DEFAULT_CARD_TYPE_SOP_RULES: CardTypeSopRules = {
  imageMaxMasks: 8,
  imageRequireAtLeastOneMask: true,
  imageDefaultRevealMode: "single",
  clozeMaxBlanks: 3,
  tableMaxRows: 6,
  tableMaxCols: 4,
  flowchartMaxNodes: 8,
  caseStemMaxChars: 1200,
};

export type SopEnforcementMode = "block" | "warn";

export type SopEnforcementConfig = {
  mode: SopEnforcementMode;
  autoCorrectOnBlurOrSave: boolean;
  minReferenceChars: number;
  medicalExceptionTerms: string[];
};

export const DEFAULT_MEDICAL_EXCEPTION_TERMS: string[] = [
  "pH",
  "mRNA",
  "tRNA",
  "rRNA",
  "cAMP",
  "cGMP",
  "e.g.",
  "i.e.",
  "vs.",
  "et al.",
  "t(14;18)",
  "t(9;22)",
];

export const DEFAULT_SOP_ENFORCEMENT: SopEnforcementConfig = {
  mode: "block",
  autoCorrectOnBlurOrSave: true,
  minReferenceChars: 6,
  medicalExceptionTerms: DEFAULT_MEDICAL_EXCEPTION_TERMS,
};

export type CardBuilderConfig = {
  cognitiveTags: CognitiveTagConfigItem[];
  memoryBehaviorTags: MemoryBehaviorTagConfigItem[];
  difficultyTags: DifficultyTagConfigItem[];
  challengeTags: ChallengeTagConfigItem[];
  examRelevanceTags: ExamRelevanceTagConfigItem[];
  pyqExams: PyqExamConfigItem[];
  pyqMinYear: number;
  enabledCardTypes: CardType[];
  requireReference: boolean;
  requireExplanation: boolean;
  requireDifficultyTag: boolean;
  enableDuplicateWarning: boolean;
  enableImageOcclusion: boolean;
  repeatLevelThresholds: [number, number, number];
  visualStyle: CardVisualStyleConfig;
  cardTypeRules?: CardTypeSopRules;
  enforcement?: SopEnforcementConfig;
};

export type SopSettings = {
  questionMaxChars: number;
  answerMaxChars: number;
  explanationMaxChars: number;
  questionMaxLineBreaks: number;
  endingPunctuationMinChars: number;
  disallowHtml: boolean;
  checkRepeatedSpaces: boolean;
  checkPunctuationSpacing: boolean;
  requireCapitalizedStart: boolean;
  checkRepeatedWords: boolean;
  checkCommonTypos: boolean;
  requireEndingPunctuation: boolean;
  builderConfig?: CardBuilderConfig;
};

export const DEFAULT_CARD_BUILDER_CONFIG: CardBuilderConfig = {
  cognitiveTags: COGNITIVE_TAGS.map((tag) => ({
    value: tag.value,
    label: tag.label,
    description: tag.description,
    defaultForgetability: COGNITIVE_TAG_FORGETABILITY[tag.value],
  })),
  memoryBehaviorTags: MEMORY_BEHAVIOR_TAGS.map((tag) => ({
    value: tag.value,
    label: tag.label,
    description: tag.description,
    forgetabilityDelta: MEMORY_BEHAVIOR_FORGETABILITY_DELTA[tag.value],
  })),
  difficultyTags: DIFFICULTY_TAGS.map((tag) => ({
    value: tag.value,
    label: tag.label,
    defaultDifficulty: DIFFICULTY_TAG_LEVEL[tag.value],
  })),
  challengeTags: CHALLENGE_TAGS.map((tag) => ({
    value: tag.value,
    label: tag.label,
    description: tag.description,
    difficultyDelta: CHALLENGE_TAG_DIFFICULTY_DELTA[tag.value],
  })),
  examRelevanceTags: EXAM_RELEVANCE_TAGS.map((tag) => ({
    value: tag.value,
    label: tag.label,
    repeatWeight:
      tag.value === "most-common" || tag.value === "first-line" || tag.value === "drug-of-choice"
      || tag.value === "gold-standard" || tag.value === "investigation-of-choice" || tag.value === "pathognomonic"
      || tag.value === "diagnostic-criteria" || tag.value === "cut-off-value"
        ? 12
        : tag.value === "classification"
          ? 5
          : 7,
  })),
  pyqExams: PYQ_EXAM_OPTIONS.map((exam) => ({
    value: exam.value,
    label: exam.label,
    hasMonths: exam.value === "INICET",
  })),
  pyqMinYear: 2015,
  enabledCardTypes: ["basic", "cloze", "image", "flowchart", "table", "case_stem"],
  requireReference: false,
  requireExplanation: false,
  requireDifficultyTag: false,
  enableDuplicateWarning: true,
  enableImageOcclusion: true,
  repeatLevelThresholds: [20, 45, 60],
  visualStyle: DEFAULT_CARD_VISUAL_STYLE,
  cardTypeRules: DEFAULT_CARD_TYPE_SOP_RULES,
  enforcement: DEFAULT_SOP_ENFORCEMENT,
};

export function normalizeCardTypeSopRules(raw?: Partial<CardTypeSopRules> | null): CardTypeSopRules {
  if (!raw || typeof raw !== "object") return DEFAULT_CARD_TYPE_SOP_RULES;
  const clamp = (val: unknown, min: number, max: number, fallback: number) =>
    typeof val === "number" && Number.isFinite(val) ? Math.max(min, Math.min(max, Math.round(val))) : fallback;
  return {
    imageMaxMasks: clamp(raw.imageMaxMasks, 1, 20, DEFAULT_CARD_TYPE_SOP_RULES.imageMaxMasks),
    imageRequireAtLeastOneMask: typeof raw.imageRequireAtLeastOneMask === "boolean"
      ? raw.imageRequireAtLeastOneMask
      : DEFAULT_CARD_TYPE_SOP_RULES.imageRequireAtLeastOneMask,
    imageDefaultRevealMode: raw.imageDefaultRevealMode === "all" ? "all" : "single",
    clozeMaxBlanks: clamp(raw.clozeMaxBlanks, 1, 10, DEFAULT_CARD_TYPE_SOP_RULES.clozeMaxBlanks),
    tableMaxRows: clamp(raw.tableMaxRows, 2, 15, DEFAULT_CARD_TYPE_SOP_RULES.tableMaxRows),
    tableMaxCols: clamp(raw.tableMaxCols, 2, 10, DEFAULT_CARD_TYPE_SOP_RULES.tableMaxCols),
    flowchartMaxNodes: clamp(raw.flowchartMaxNodes, 2, 20, DEFAULT_CARD_TYPE_SOP_RULES.flowchartMaxNodes),
    caseStemMaxChars: clamp(raw.caseStemMaxChars, 200, 5000, DEFAULT_CARD_TYPE_SOP_RULES.caseStemMaxChars),
  };
}

export function normalizeSopEnforcement(raw?: Partial<SopEnforcementConfig> | null): SopEnforcementConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_SOP_ENFORCEMENT;
  const terms = Array.isArray(raw.medicalExceptionTerms)
    ? raw.medicalExceptionTerms.map((t) => String(t).trim()).filter(Boolean).slice(0, 100)
    : DEFAULT_SOP_ENFORCEMENT.medicalExceptionTerms;
  return {
    mode: raw.mode === "warn" ? "warn" : "block",
    autoCorrectOnBlurOrSave: typeof raw.autoCorrectOnBlurOrSave === "boolean"
      ? raw.autoCorrectOnBlurOrSave
      : DEFAULT_SOP_ENFORCEMENT.autoCorrectOnBlurOrSave,
    minReferenceChars: typeof raw.minReferenceChars === "number" && Number.isFinite(raw.minReferenceChars)
      ? Math.max(0, Math.min(100, Math.round(raw.minReferenceChars)))
      : DEFAULT_SOP_ENFORCEMENT.minReferenceChars,
    medicalExceptionTerms: terms,
  };
}

export function normalizeCardVisualStyle(raw?: Partial<CardVisualStyleConfig> | null): CardVisualStyleConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_CARD_VISUAL_STYLE;
  const fontFamily = CARD_FONT_FAMILIES.some((item) => item.value === raw.fontFamily)
    ? (raw.fontFamily as CardFontFamily)
    : DEFAULT_CARD_VISUAL_STYLE.fontFamily;
  const clamp = (val: unknown, min: number, max: number, fallback: number) =>
    typeof val === "number" && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;
  return {
    fontFamily,
    questionFontSize: clamp(raw.questionFontSize, 12, 28, DEFAULT_CARD_VISUAL_STYLE.questionFontSize),
    answerFontSize: clamp(raw.answerFontSize, 12, 26, DEFAULT_CARD_VISUAL_STYLE.answerFontSize),
    explanationFontSize: clamp(raw.explanationFontSize, 11, 22, DEFAULT_CARD_VISUAL_STYLE.explanationFontSize),
    richMediaFontSize: clamp(raw.richMediaFontSize, 10, 20, DEFAULT_CARD_VISUAL_STYLE.richMediaFontSize),
    lineHeight: clamp(raw.lineHeight, 1.15, 2.0, DEFAULT_CARD_VISUAL_STYLE.lineHeight),
    richMediaFrameHeight: clamp(raw.richMediaFrameHeight, 220, 560, DEFAULT_CARD_VISUAL_STYLE.richMediaFrameHeight),
    normalizePastedText: typeof raw.normalizePastedText === "boolean"
      ? raw.normalizePastedText
      : DEFAULT_CARD_VISUAL_STYLE.normalizePastedText,
  };
}

export function normalizeCardBuilderConfig(raw?: Partial<CardBuilderConfig> | null): CardBuilderConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_CARD_BUILDER_CONFIG;
  return {
    cognitiveTags: Array.isArray(raw.cognitiveTags) && raw.cognitiveTags.length > 0
      ? raw.cognitiveTags
      : DEFAULT_CARD_BUILDER_CONFIG.cognitiveTags,
    memoryBehaviorTags: Array.isArray(raw.memoryBehaviorTags)
      ? raw.memoryBehaviorTags
      : DEFAULT_CARD_BUILDER_CONFIG.memoryBehaviorTags,
    difficultyTags: Array.isArray(raw.difficultyTags)
      ? raw.difficultyTags
      : DEFAULT_CARD_BUILDER_CONFIG.difficultyTags,
    challengeTags: Array.isArray(raw.challengeTags)
      ? raw.challengeTags
      : DEFAULT_CARD_BUILDER_CONFIG.challengeTags,
    examRelevanceTags: Array.isArray(raw.examRelevanceTags)
      ? raw.examRelevanceTags
      : DEFAULT_CARD_BUILDER_CONFIG.examRelevanceTags,
    pyqExams: Array.isArray(raw.pyqExams) && raw.pyqExams.length > 0
      ? raw.pyqExams
      : DEFAULT_CARD_BUILDER_CONFIG.pyqExams,
    pyqMinYear: typeof raw.pyqMinYear === "number" && raw.pyqMinYear >= 1970 && raw.pyqMinYear <= 2035
      ? raw.pyqMinYear
      : DEFAULT_CARD_BUILDER_CONFIG.pyqMinYear,
    enabledCardTypes: Array.isArray(raw.enabledCardTypes) && raw.enabledCardTypes.length > 0
      ? raw.enabledCardTypes
      : DEFAULT_CARD_BUILDER_CONFIG.enabledCardTypes,
    requireReference: typeof raw.requireReference === "boolean" ? raw.requireReference : DEFAULT_CARD_BUILDER_CONFIG.requireReference,
    requireExplanation: typeof raw.requireExplanation === "boolean" ? raw.requireExplanation : DEFAULT_CARD_BUILDER_CONFIG.requireExplanation,
    requireDifficultyTag: typeof raw.requireDifficultyTag === "boolean" ? raw.requireDifficultyTag : DEFAULT_CARD_BUILDER_CONFIG.requireDifficultyTag,
    enableDuplicateWarning: typeof raw.enableDuplicateWarning === "boolean" ? raw.enableDuplicateWarning : DEFAULT_CARD_BUILDER_CONFIG.enableDuplicateWarning,
    enableImageOcclusion: typeof raw.enableImageOcclusion === "boolean" ? raw.enableImageOcclusion : DEFAULT_CARD_BUILDER_CONFIG.enableImageOcclusion,
    repeatLevelThresholds: Array.isArray(raw.repeatLevelThresholds) && raw.repeatLevelThresholds.length === 3
      ? [
          Number(raw.repeatLevelThresholds[0]) || 20,
          Number(raw.repeatLevelThresholds[1]) || 45,
          Number(raw.repeatLevelThresholds[2]) || 60,
        ]
      : DEFAULT_CARD_BUILDER_CONFIG.repeatLevelThresholds,
    visualStyle: normalizeCardVisualStyle(raw.visualStyle),
    cardTypeRules: normalizeCardTypeSopRules(raw.cardTypeRules),
    enforcement: normalizeSopEnforcement(raw.enforcement),
  };
}

export const DEFAULT_SOP_SETTINGS: SopSettings = {
  questionMaxChars: 500,
  answerMaxChars: 1000,
  explanationMaxChars: 500,
  questionMaxLineBreaks: 2,
  endingPunctuationMinChars: 80,
  disallowHtml: true,
  checkRepeatedSpaces: true,
  checkPunctuationSpacing: true,
  requireCapitalizedStart: true,
  checkRepeatedWords: true,
  checkCommonTypos: true,
  requireEndingPunctuation: true,
  builderConfig: DEFAULT_CARD_BUILDER_CONFIG,
};

const COMMON_TYPOS: Record<string, string> = {
  teh: "the", recieve: "receive", recieved: "received", seperate: "separate",
  occured: "occurred", occurence: "occurrence", definately: "definitely",
  accomodate: "accommodate", adress: "address", grammer: "grammar",
  untill: "until", wich: "which", becuase: "because", begining: "beginning",
  commited: "committed", enviroment: "environment", goverment: "government",
  independant: "independent", neccessary: "necessary", possble: "possible",
  recomend: "recommend", succesful: "successful", transfered: "transferred",
  writting: "writing", alot: "a lot",
  hypertention: "hypertension", diabetis: "diabetes", inflamatory: "inflammatory",
  hemorhage: "hemorrhage", hemmorhage: "hemorrhage", anuerysm: "aneurysm",
  diarhea: "diarrhea", diarrheoa: "diarrhea", dyspnea: "dyspnea", dyspnoea: "dyspnoea",
  syptom: "symptom", symtoms: "symptoms", diagosis: "diagnosis",
  theraphy: "therapy", treatement: "treatment", patinet: "patient",
  bactria: "bacteria", viruse: "virus", malignat: "malignant",
  benigin: "benign", metastsis: "metastasis", ischeamia: "ischemia",
};

function startsWithExceptionTerm(text: string, exceptions: readonly string[]): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return exceptions.some((term) => trimmed.startsWith(term));
}

function endsWithExceptionTerm(text: string, exceptions: readonly string[]): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return exceptions.some((term) => trimmed.endsWith(term));
}

function preserveCaseReplacement(original: string, replacement: string): string {
  if (original === original.toUpperCase()) return replacement.toUpperCase();
  if (original[0] && original[0] === original[0].toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function autoCorrectSopText(
  rawText: string,
  settings: SopSettings = DEFAULT_SOP_SETTINGS,
  options?: { allowEndingPunctuation?: boolean; allowCapitalizeStart?: boolean },
): { text: string; changes: string[] } {
  if (!rawText || !rawText.trim()) return { text: rawText, changes: [] };

  const builderConfig = normalizeCardBuilderConfig(settings.builderConfig);
  const enforcement = normalizeSopEnforcement(builderConfig.enforcement);
  const exceptions = enforcement.medicalExceptionTerms;
  const changes: string[] = [];
  let next = rawText;

  if (builderConfig.visualStyle.normalizePastedText) {
    const sanitized = sanitizePastedPlainText(next);
    if (sanitized !== next) {
      next = sanitized;
      changes.push("normalized spacing/tabs");
    }
  }

  if (settings.disallowHtml && /<[^>]+>/.test(next)) {
    const stripped = next.replace(/<[^>]+>/g, " ");
    if (stripped !== next) {
      next = stripped;
      changes.push("removed HTML tags");
    }
  }

  if (settings.checkRepeatedSpaces) {
    const collapsed = next
      .split("\n")
      .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
      .join("\n")
      .trim();
    if (collapsed !== next) {
      next = collapsed;
      changes.push("collapsed extra spaces");
    }
  }

  if (settings.checkPunctuationSpacing) {
    // Remove space before , . ! ? ; :
    let fixedPunct = next.replace(/[ \t]+([,.!?;:])/g, "$1");
    // Ensure a space after comma or semicolon when followed by a letter (not numbers/ratios)
    fixedPunct = fixedPunct.replace(/([,;])([A-Za-z])/g, "$1 $2");
    if (fixedPunct !== next) {
      next = fixedPunct;
      changes.push("fixed punctuation spacing");
    }
  }

  if (settings.checkRepeatedWords) {
    const deduped = next.replace(/\b([A-Za-z]{2,})\s+\1\b/gi, "$1");
    if (deduped !== next) {
      next = deduped;
      changes.push("removed repeated word");
    }
  }

  if (settings.checkCommonTypos) {
    let typoFixedCount = 0;
    const typoCorrected = next.replace(/\b([A-Za-z]+)\b/g, (word) => {
      const replacement = COMMON_TYPOS[word.toLowerCase()];
      if (!replacement) return word;
      typoFixedCount += 1;
      return preserveCaseReplacement(word, replacement);
    });
    if (typoFixedCount > 0 && typoCorrected !== next) {
      next = typoCorrected;
      changes.push(`fixed ${typoFixedCount} typo${typoFixedCount === 1 ? "" : "s"}`);
    }
  }

  const allowCapitalizeStart = options?.allowCapitalizeStart !== false;
  if (
    allowCapitalizeStart &&
    settings.requireCapitalizedStart &&
    /^[a-z]/.test(next) &&
    !startsWithExceptionTerm(next, exceptions)
  ) {
    next = next[0].toUpperCase() + next.slice(1);
    changes.push("capitalized start");
  }

  const allowEnding = options?.allowEndingPunctuation !== false;
  if (
    allowEnding &&
    settings.requireEndingPunctuation &&
    next.length > settings.endingPunctuationMinChars &&
    !/[.!?…]$/.test(next) &&
    !endsWithExceptionTerm(next, exceptions)
  ) {
    next = `${next}.`;
    changes.push("added ending period");
  }

  return { text: next, changes: [...new Set(changes)] };
}

export type SopIssueField = "question" | "answer" | "explanation" | "reference" | "media" | "tags";

export type SopFieldIssue = {
  field: SopIssueField;
  message: string;
  severity: "error" | "warning";
};

export function checkSopWritingQuality(text: string, settings: SopSettings = DEFAULT_SOP_SETTINGS): string[] {
  const clean = text.trim();
  if (!clean) return [];

  const builderConfig = normalizeCardBuilderConfig(settings.builderConfig);
  const exceptions = normalizeSopEnforcement(builderConfig.enforcement).medicalExceptionTerms;

  const violations: string[] = [];
  if (settings.checkRepeatedSpaces && /[ \t]{2,}/.test(clean)) {
    violations.push("Repeated spaces are not allowed.");
  }
  if (settings.checkPunctuationSpacing && /[ \t]+[,.!?;]/.test(clean)) {
    violations.push("Remove spaces before punctuation.");
  }
  if (settings.checkRepeatedWords && /\b([a-z]{2,})\s+\1\b/i.test(clean)) {
    violations.push("Repeated words may be present.");
  }
  if (
    settings.requireEndingPunctuation &&
    clean.length > settings.endingPunctuationMinChars &&
    !/[.!?…]$/.test(clean) &&
    !endsWithExceptionTerm(clean, exceptions)
  ) {
    violations.push("Consider ending the text with punctuation.");
  }
  if (settings.checkCommonTypos) {
    for (const word of clean.toLowerCase().match(/[a-z]+/g) ?? []) {
      const replacement = COMMON_TYPOS[word];
      if (replacement) violations.push(`Spelling mistake: ${word} should be ${replacement}.`);
    }
  }
  return [...new Set(violations)].slice(0, 20);
}

export type SopDetailedInput = {
  cardType?: CardType;
  front: string;
  back: string;
  explanation?: string;
  reference?: string;
  clozeText?: string;
  caseStem?: string;
  imageOcclusions?: ImageOcclusionBox[];
  table?: TableCardData;
  flowchart?: FlowchartCardData;
  difficultyTag?: string | null;
};

export function countClozeBlanks(text: string): number {
  const bracketMatches = text.match(/\[[^\]]+\]/g)?.length ?? 0;
  const braceMatches = text.match(/\{\{(?:c\d+::[^}]+|blank)\}\}/g)?.length ?? 0;
  return bracketMatches + braceMatches;
}

export function checkSopGuidelinesDetailed(
  input: SopDetailedInput,
  settings: SopSettings = DEFAULT_SOP_SETTINGS,
): SopFieldIssue[] {
  const builderConfig = normalizeCardBuilderConfig(settings.builderConfig);
  const rules = normalizeCardTypeSopRules(builderConfig.cardTypeRules);
  const enforcement = normalizeSopEnforcement(builderConfig.enforcement);
  const severity: "error" | "warning" = enforcement.mode === "warn" ? "warning" : "error";

  const cardType = input.cardType ?? "basic";
  const questionText = cardType === "cloze"
    ? (input.clozeText ?? input.front ?? "")
    : cardType === "case_stem"
      ? (input.caseStem || input.front || "")
      : (input.front ?? "");
  const answerText = input.back ?? "";
  const explanationText = input.explanation ?? "";
  const referenceText = input.reference ?? "";

  const issues: SopFieldIssue[] = [];
  const push = (field: SopIssueField, message: string, itemSeverity: "error" | "warning" = severity) => {
    if (!issues.some((i) => i.field === field && i.message === message)) {
      issues.push({ field, message, severity: itemSeverity });
    }
  };

  const qLimit = cardType === "case_stem" ? rules.caseStemMaxChars : settings.questionMaxChars;
  if (questionText.length > qLimit) {
    push("question", `Question exceeds ${qLimit} character limit (${questionText.length}).`);
  }
  if (answerText.length > settings.answerMaxChars) {
    push("answer", `Answer exceeds ${settings.answerMaxChars} character limit (${answerText.length}).`);
  }
  if (explanationText.length > settings.explanationMaxChars) {
    push("explanation", `Explanation exceeds ${settings.explanationMaxChars} character limit (${explanationText.length}).`);
  }
  const lineBreaks = (questionText.match(/\n/g) ?? []).length;
  if (lineBreaks > settings.questionMaxLineBreaks) {
    push("question", `Question has too many line breaks (${lineBreaks}). Maximum allowed: ${settings.questionMaxLineBreaks}.`);
  }
  if (settings.disallowHtml && /<[^>]+>/.test(questionText)) {
    push("question", "HTML tags are not allowed in the question field.");
  }
  if (settings.disallowHtml && /<[^>]+>/.test(answerText)) {
    push("answer", "HTML tags are not allowed in the answer field.");
  }

  for (const msg of checkSopWritingQuality(questionText, settings)) {
    push("question", msg);
  }
  for (const msg of checkSopWritingQuality(answerText, settings)) {
    push("answer", msg);
  }
  for (const msg of checkSopWritingQuality(explanationText, settings)) {
    push("explanation", msg);
  }

  if (builderConfig.requireExplanation && !explanationText.trim()) {
    push("explanation", "Explanation is required by SOP.");
  }
  if (builderConfig.requireReference) {
    const trimmedRef = referenceText.trim();
    if (!trimmedRef) {
      push("reference", "Reference citation is required by SOP.");
    } else if (trimmedRef.length < enforcement.minReferenceChars) {
      push("reference", `Reference must be at least ${enforcement.minReferenceChars} characters.`);
    }
  }
  if (builderConfig.requireDifficultyTag && !input.difficultyTag) {
    push("tags", "Difficulty tag is required by SOP.");
  }

  // Card-type specific SOP checks
  if (cardType === "image" && builderConfig.enableImageOcclusion) {
    const masks = Array.isArray(input.imageOcclusions) ? input.imageOcclusions : [];
    if (rules.imageRequireAtLeastOneMask && masks.length === 0) {
      push("media", "Image occlusion requires at least 1 mask.");
    }
    if (masks.length > rules.imageMaxMasks) {
      push("media", `Image has ${masks.length} masks; maximum allowed is ${rules.imageMaxMasks}.`);
    }
    if (masks.some((m) => m.width < 0.03 || m.height < 0.03)) {
      push("media", "One or more image masks are too small (< 3%) to tap reliably on mobile.", "warning");
    }
  }

  if (cardType === "cloze") {
    const blanks = countClozeBlanks(questionText);
    if (blanks === 0) {
      push("question", "Cloze card must contain at least 1 [blank].");
    } else if (blanks > rules.clozeMaxBlanks) {
      push("question", `Cloze card has ${blanks} blanks; maximum allowed is ${rules.clozeMaxBlanks}.`);
    }
  }

  if (cardType === "table" && input.table) {
    const rowCount = input.table.rows?.length ?? 0;
    const colCount = input.table.columns?.length ?? 0;
    if (rowCount > rules.tableMaxRows) {
      push("media", `Table has ${rowCount} rows; maximum allowed is ${rules.tableMaxRows}.`);
    }
    if (colCount > rules.tableMaxCols) {
      push("media", `Table has ${colCount} columns; maximum allowed is ${rules.tableMaxCols}.`);
    }
  }

  if (cardType === "flowchart" && input.flowchart) {
    const nodeCount = input.flowchart.nodes?.length ?? 0;
    if (nodeCount > rules.flowchartMaxNodes) {
      push("media", `Flowchart has ${nodeCount} nodes; maximum allowed is ${rules.flowchartMaxNodes}.`);
    }
  }

  return issues.slice(0, 30);
}

export function checkSopGuidelines(
  question: string,
  answer: string,
  explanation: string,
  settings: SopSettings = DEFAULT_SOP_SETTINGS,
): string[] {
  const violations: string[] = [];
  if (question.length > settings.questionMaxChars) {
    violations.push(`Question exceeds ${settings.questionMaxChars} character limit (${question.length}).`);
  }
  if (answer.length > settings.answerMaxChars) {
    violations.push(`Answer exceeds ${settings.answerMaxChars} character limit (${answer.length}).`);
  }
  if (explanation.length > settings.explanationMaxChars) {
    violations.push(`Explanation exceeds ${settings.explanationMaxChars} character limit (${explanation.length}).`);
  }
  const lineBreaks = (question.match(/\n/g) ?? []).length;
  if (lineBreaks > settings.questionMaxLineBreaks) {
    violations.push(`Question has too many line breaks (${lineBreaks}). Maximum allowed: ${settings.questionMaxLineBreaks}.`);
  }
  if (settings.disallowHtml && (/<[^>]+>/.test(question) || /<[^>]+>/.test(answer))) {
    violations.push("HTML tags are not allowed in question or answer fields.");
  }

  for (const text of [question, answer, explanation]) {
    violations.push(...checkSopWritingQuality(text, settings));
  }
  return [...new Set(violations)].slice(0, 20);
}

export type RepeatProbabilityLevel = 1 | 2 | 3 | 4;
export type RepeatProbabilityBand = "Low" | "Moderate" | "High" | "Very High";

export interface RepeatProbabilityPyqItem {
  isPyq?: boolean | null;
  pyqExam?: string | null;
  pyqOtherExam?: string | null;
  pyqMonth?: string | null;
  pyqYear?: number | null;
}

export interface RepeatProbabilityInput extends RepeatProbabilityPyqItem {
  examRelevanceTags?: readonly string[] | null;
  category?: string | null;
  challengeTag?: string | null;
  difficultyTag?: string | null;
  /** Sibling PYT cards in the same subtopic/topic/deck scope (excluding the current card). */
  scopePyqCards?: readonly RepeatProbabilityPyqItem[];
  referenceYear?: number;
  builderConfig?: CardBuilderConfig | null;
}

export interface RepeatProbabilityBreakdown {
  level: RepeatProbabilityLevel;
  score: number;
  band: RepeatProbabilityBand;
  pyqSignal: number;
  examTagSignal: number;
  patternSignal: number;
  distinctPyqCount: number;
  distinctExamCount: number;
  recentPyqCount: number;
}

const EXAM_RELEVANCE_REPEAT_WEIGHTS: Record<ExamRelevanceTag, number> = {
  "most-common": 12,
  "first-line": 12,
  "drug-of-choice": 12,
  "gold-standard": 12,
  "investigation-of-choice": 12,
  pathognomonic: 12,
  "diagnostic-criteria": 12,
  "cut-off-value": 12,
  contraindication: 7,
  complication: 7,
  "side-effect": 7,
  "mechanism-of-action": 7,
  "risk-factor": 7,
  "hallmark-feature": 7,
  classification: 5,
};

const COGNITIVE_REPEAT_WEIGHTS: Record<CardCategory, number> = {
  "mechanism-based": 6,
  "application-based": 6,
  comparative: 4,
  "image-based": 4,
  conceptual: 3,
  factual: 2,
};

const CHALLENGE_REPEAT_WEIGHTS: Record<ChallengeTag, number> = {
  "trap-prone": 6,
  integrated: 5,
  multistep: 4,
  "memory-heavy": 2,
};

export function getRepeatProbabilityLevel(
  score: number,
  thresholds: readonly [number, number, number] = [20, 45, 60],
): RepeatProbabilityLevel {
  if (score > thresholds[2]) return 4;
  if (score > thresholds[1]) return 3;
  if (score > thresholds[0]) return 2;
  return 1;
}

export function getRepeatProbabilityBand(
  score: number,
  thresholds: readonly [number, number, number] = [20, 45, 60],
): RepeatProbabilityBand {
  const level = getRepeatProbabilityLevel(score, thresholds);
  if (level === 4) return "Very High";
  if (level === 3) return "High";
  if (level === 2) return "Moderate";
  return "Low";
}

function getNormalizedPyqExamKey(item: RepeatProbabilityPyqItem): string {
  const exam = item.pyqExam?.trim();
  if (!exam) return "";
  if (exam === "OTHER") {
    const custom = item.pyqOtherExam?.trim().toLowerCase();
    return custom ? `OTHER:${custom}` : "OTHER";
  }
  return exam.toUpperCase();
}

function getPyqRecencyWeight(pyqYear: number | null | undefined, referenceYear: number): number {
  if (!pyqYear || !Number.isFinite(pyqYear)) return 0.5;
  const age = Math.max(0, referenceYear - pyqYear);
  if (age <= 2) return 1.0;
  if (age <= 5) return 0.85;
  if (age <= 8) return 0.6;
  return 0.4;
}

export function calculateRepeatProbability(input: RepeatProbabilityInput): RepeatProbabilityBreakdown {
  const referenceYear = input.referenceYear ?? new Date().getFullYear();

  const allPyqItems: RepeatProbabilityPyqItem[] = [
    ...(input.scopePyqCards ?? []).filter((item) => item.isPyq),
    ...(input.isPyq ? [input] : []),
  ];

  const distinctEvents = new Map<string, { examKey: string; year: number | null; weight: number }>();
  const distinctExams = new Set<string>();

  allPyqItems.forEach((item, index) => {
    const examKey = getNormalizedPyqExamKey(item);
    const monthKey = examKey === "INICET" ? normalizePyqMonth(item.pyqMonth) : "";
    const year = typeof item.pyqYear === "number" && Number.isFinite(item.pyqYear) ? item.pyqYear : null;
    if (examKey) distinctExams.add(examKey);

    const eventKey = examKey && year ? `${examKey}:${monthKey}:${year}` : `anon-${index}`;
    const weight = getPyqRecencyWeight(year, referenceYear);
    const existing = distinctEvents.get(eventKey);
    if (!existing || weight > existing.weight) {
      distinctEvents.set(eventKey, { examKey, year, weight });
    }
  });

  let weightedPyqSum = 0;
  let recentPyqCount = 0;
  for (const ev of distinctEvents.values()) {
    weightedPyqSum += ev.weight;
    if (ev.year !== null && referenceYear - ev.year <= 5) {
      recentPyqCount += 1;
    }
  }

  const basePyqScore = Math.min(40, Math.round(weightedPyqSum * 14));
  const crossExamBonus = distinctExams.size > 1 ? Math.min(15, (distinctExams.size - 1) * 7) : 0;
  const pyqSignal = Math.min(55, basePyqScore + crossExamBonus);

  const activeConfig = input.builderConfig ?? DEFAULT_CARD_BUILDER_CONFIG;
  const uniqueExamTags = [...new Set((input.examRelevanceTags ?? []).filter((t): t is string => typeof t === "string" && t.trim().length > 0))];
  const examTagSum = uniqueExamTags.reduce((sum, tag) => {
    const customWeight = activeConfig.examRelevanceTags.find((item) => item.value === tag)?.repeatWeight;
    return sum + (customWeight ?? EXAM_RELEVANCE_REPEAT_WEIGHTS[tag as ExamRelevanceTag] ?? 7);
  }, 0);
  const examTagSignal = Math.min(30, examTagSum);

  const cognitivePts = COGNITIVE_REPEAT_WEIGHTS[normalizeCardCategory(input.category)] ?? 2;
  const challengePts = input.challengeTag ? (CHALLENGE_REPEAT_WEIGHTS[input.challengeTag as ChallengeTag] ?? 3) : 0;
  let patternSignal = Math.min(15, cognitivePts + challengePts);

  if (normalizeDifficultyTag(input.difficultyTag) === "very-hard-rare" && recentPyqCount < 2) {
    patternSignal -= 12;
  }

  const score = Math.max(0, Math.min(100, pyqSignal + examTagSignal + patternSignal));
  const thresholds = activeConfig.repeatLevelThresholds;
  const level = getRepeatProbabilityLevel(score, thresholds);

  return {
    level,
    score,
    band: getRepeatProbabilityBand(score, thresholds),
    pyqSignal,
    examTagSignal,
    patternSignal,
    distinctPyqCount: distinctEvents.size,
    distinctExamCount: distinctExams.size,
    recentPyqCount,
  };
}

export interface SimilarQuestionCandidate {
  id: string;
  front: string;
  deckTitle?: string | null;
}

export interface SimilarQuestionMatch {
  id: string;
  front: string;
  deckTitle?: string | null;
  similarity: number;
}

const SIMILARITY_STOPWORDS = new Set([
  "the", "is", "are", "was", "were", "what", "which", "who", "whom", "whose",
  "when", "where", "why", "how", "a", "an", "and", "or", "of", "in", "on",
  "at", "to", "for", "with", "by", "from", "as", "into", "about", "that",
  "this", "these", "those", "most", "common", "following", "seen", "patient",
]);

function tokenizeQuestionForSimilarity(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !SIMILARITY_STOPWORDS.has(token));
}

export function findSimilarQuestions(
  query: string,
  candidates: readonly SimilarQuestionCandidate[],
  excludeCardId?: string | null,
): SimilarQuestionMatch[] {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 10) return [];

  const normalizedQuery = cleanQuery.toLowerCase().replace(/\s+/g, " ");
  const queryTokens = new Set(tokenizeQuestionForSimilarity(cleanQuery));
  if (queryTokens.size < 2 && normalizedQuery.length < 14) return [];

  const matches: SimilarQuestionMatch[] = [];

  for (const candidate of candidates) {
    if (excludeCardId && candidate.id === excludeCardId) continue;
    const cleanFront = candidate.front.trim();
    if (!cleanFront) continue;

    const normalizedFront = cleanFront.toLowerCase().replace(/\s+/g, " ");
    if (
      normalizedQuery.length >= 12
      && (normalizedFront.includes(normalizedQuery) || normalizedQuery.includes(normalizedFront))
    ) {
      matches.push({
        id: candidate.id,
        front: cleanFront,
        deckTitle: candidate.deckTitle ?? null,
        similarity: normalizedFront === normalizedQuery ? 1 : 0.85,
      });
      continue;
    }

    const candidateTokens = new Set(tokenizeQuestionForSimilarity(cleanFront));
    if (candidateTokens.size === 0 || queryTokens.size === 0) continue;

    let intersection = 0;
    for (const token of queryTokens) {
      if (candidateTokens.has(token)) intersection += 1;
    }
    const union = queryTokens.size + candidateTokens.size - intersection;
    const jaccard = union > 0 ? intersection / union : 0;

    if (intersection >= 2 && jaccard >= 0.45) {
      matches.push({
        id: candidate.id,
        front: cleanFront,
        deckTitle: candidate.deckTitle ?? null,
        similarity: Number(jaccard.toFixed(2)),
      });
    }
  }

  return matches.sort((a, b) => b.similarity - a.similarity).slice(0, 3);
}

export const DEFAULT_MEDICAL_STREAMS = [
  { value: "UG", label: "UG (MBBS)" },
  { value: "PG", label: "PG (NEET PG / INICET)" },
  { value: "SS", label: "SS (NEET SS / DM / MCh)" },
] as const;

export const SS_SUBJECT_OPTIONS = [
  "Cardiology",
  "Neurology",
  "Gastroenterology",
  "Nephrology",
  "Pulmonology",
  "Endocrinology",
  "Hematology",
  "Rheumatology",
  "Medical Oncology",
  "Neurosurgery",
  "Urology",
  "Surgical Gastroenterology",
  "Cardiothoracic Surgery",
  "Pediatric Surgery",
] as const;

export type EducatorTrack = {
  id: string;
  name: string;
  brandName?: string | null;
  stream: string;
  ssSubjects: string[];
  userId?: string | null;
  userEmail?: string | null;
  userDisplayName?: string | null;
  isDefault: boolean;
  isActive: boolean;
  deckCount?: number;
  subjectCount?: number;
};

export type DeckWorkflowStatus =
  | "DRAFT"
  | "IN_REVIEW"
  | "READY_FOR_EDUCATOR"
  | "SENT_TO_EDUCATOR"
  | "EDUCATOR_APPROVED"
  | "PUBLISHED"
  | "REJECTED";

export const DECK_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "Under Review",
  UNDER_REVIEW: "Under Review",
  READY_FOR_EDUCATOR: "Ready for Educator",
  SENT_TO_EDUCATOR: "Sent to Educator",
  EDUCATOR_APPROVED: "Educator Approved",
  PUBLISHED: "Published",
  REJECTED: "Needs Revision",
};





