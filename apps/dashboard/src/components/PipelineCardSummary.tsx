import {
  formatPyqSummary,
  getChallengeTagLabel,
  getCognitiveTagLabel,
  getDifficultyTagLabel,
  getExamRelevanceTagLabels,
  MEMORY_BEHAVIOR_TAGS,
} from "@flashcards/shared";

export type CardSummaryItem = { label: string; value: string; fullText?: string };

export function truncateSummaryText(text: string, maxLength = 48) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export function getCardSummarySections(card: any): {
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

export function renderCardSummaryItems(items: CardSummaryItem[], className: string, adaptive = false) {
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
