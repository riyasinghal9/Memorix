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

export type CardCategory = "factual" | "conceptual";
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

export type CardTypeData = {
  flowchart?: FlowchartCardData;
  table?: TableCardData;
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
};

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
};

export function checkSopWritingQuality(text: string, settings: SopSettings = DEFAULT_SOP_SETTINGS): string[] {
  const clean = text.trim();
  if (!clean) return [];

  const violations: string[] = [];
  if (settings.checkRepeatedSpaces && /\s{2,}/.test(clean)) {
    violations.push("Repeated spaces are not allowed.");
  }
  if (settings.checkPunctuationSpacing && /\s[,.!?;]/.test(clean)) {
    violations.push("Remove spaces before punctuation.");
  }
  if (settings.requireCapitalizedStart && /^[a-z]/.test(clean)) {
    violations.push("Text must start with a capital letter.");
  }
  if (settings.checkRepeatedWords && /\b([a-z]+)\s+\1\b/i.test(clean)) {
    violations.push("Repeated words may be present.");
  }
  if (settings.requireEndingPunctuation && clean.length > settings.endingPunctuationMinChars && !/[.!?]$/.test(clean)) {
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

const COMMON_TYPOS: Record<string, string> = {
  teh: "the", recieve: "receive", recieved: "received", seperate: "separate",
  occured: "occurred", occurence: "occurrence", definately: "definitely",
  accomodate: "accommodate", adress: "address", grammer: "grammar",
  untill: "until", wich: "which", becuase: "because", begining: "beginning",
  commited: "committed", enviroment: "environment", goverment: "government",
  independant: "independent", neccessary: "necessary", possble: "possible",
  recomend: "recommend", succesful: "successful", transfered: "transferred",
  writting: "writing", alot: "a lot",
};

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


