import { useState } from "react";
import {
  calculateRepeatProbability,
  CARD_TYPE_OPTIONS,
  checkSopGuidelines,
  getAutoDifficultyLevel,
  getAutoForgetabilityProbability,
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
  type RepeatProbabilityPyqItem,
  type SopSettings,
} from "@flashcards/shared";
import { api } from "../api";
import { parseClozeInput } from "../cloze";
import { ExamRelevanceTagChecklist } from "./ExamRelevanceTagChecklist";
import { MemoryBehaviorTagDropdown } from "./MemoryBehaviorTagDropdown";
import { PyqSelector } from "./PyqSelector";
import { RepeatProbabilityPreview } from "./RepeatProbabilityPreview";
import { FlowchartEditor, TableEditor } from "./RichCardEditors";

type InlineCardEditorProps = {
  card: any;
  cardNumber: number;
  sopSettings: SopSettings;
  scopeCards: any[];
  crossDeckPyqCards?: RepeatProbabilityPyqItem[];
  onCancel: () => void;
  onSaved: (updatedCard: any) => void;
};

export function InlineCardEditor({
  card,
  cardNumber,
  sopSettings,
  scopeCards,
  crossDeckPyqCards = [],
  onCancel,
  onSaved,
}: InlineCardEditorProps) {
  const builderConfig = normalizeCardBuilderConfig(sopSettings.builderConfig);
  const initialType = card.cardType as CardType;
  const normalizedCategory = normalizeCardCategory(card.category);

  const [editCardType, setEditCardType] = useState<CardType>(initialType);
  const [editFront, setEditFront] = useState(
    initialType === "cloze"
      ? (card.clozeText ?? card.front)
          .replace(/\{\{blank\}\}/g, `[${card.back}]`)
          .replace(/\[\.\.\.\]/g, `[${card.back}]`)
      : card.front,
  );
  const [editBack, setEditBack] = useState(card.back ?? "");
  const [editExplanation, setEditExplanation] = useState(card.explanation ?? "");
  const [editReference, setEditReference] = useState(card.reference ?? "");
  const [editMemoryBehaviorTag, setEditMemoryBehaviorTag] = useState(card.memoryBehaviorTag ?? "");
  const [editExamRelevanceTags, setEditExamRelevanceTags] = useState<string[]>(() =>
    normalizeExamRelevanceTags(card.examRelevanceTags, builderConfig),
  );
  const [editIsPyq, setEditIsPyq] = useState(Boolean(card.isPyq));
  const [editPyqExam, setEditPyqExam] = useState(() => normalizePyqExam(card.pyqExam));
  const [editPyqOtherExam, setEditPyqOtherExam] = useState(card.pyqOtherExam ?? "");
  const [editPyqMonth, setEditPyqMonth] = useState(() => normalizePyqMonth(card.pyqMonth));
  const [editPyqYear, setEditPyqYear] = useState(card.pyqYear ? String(card.pyqYear) : "");
  const [editPersonalNote, setEditPersonalNote] = useState(card.personalNote ?? "");
  const [editCategory, setEditCategory] = useState<CardCategory>(normalizedCategory);
  const [editDifficulty, setEditDifficulty] = useState(
    String(card.difficulty ?? getAutoDifficultyLevel(card.difficultyTag, card.challengeTag)),
  );
  const [editDifficultyTag, setEditDifficultyTag] = useState(() => normalizeDifficultyTag(card.difficultyTag));
  const [editChallengeTag, setEditChallengeTag] = useState(() => normalizeChallengeTag(card.challengeTag));
  const [editForgetabilityProbability, setEditForgetabilityProbability] = useState(
    String(card.forgetabilityProbability ?? getAutoForgetabilityProbability(normalizedCategory, card.memoryBehaviorTag)),
  );
  const [editCaseStem, setEditCaseStem] = useState(card.caseStem ?? "");
  const [editCardData, setEditCardData] = useState<CardTypeData>(() => (card.cardData ?? {}) as CardTypeData);
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function changeEditedCardType(type: CardType) {
    setEditCardType(type);
    setEditCaseStem("");
    setEditCardData({});
    setEditImageFile(null);
  }

  async function handleSave() {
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

    const parsedCloze = type === "cloze" ? parseClozeInput(editFront.trim()) : null;
    if (typeof parsedCloze === "string") {
      setError(parsedCloze);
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

    setSaving(true);
    setError("");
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
        const uploaded = await api.uploadContentCardImage(card.id, editImageFile);
        updated.imageUrl = uploaded.imageUrl;
      }
      onSaved(updated);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card-builder-layout edit-existing-card-layout" data-testid={`inline-card-editor-${card.id}`}>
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
        {error && (
          <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "8px 12px", marginBottom: 10, color: "var(--red)", fontSize: 12.5 }}>
            {error}
          </div>
        )}
        <div className="create-card-type">
          <div className="form-group create-card-field">
            <label htmlFor={`inline-edit-card-type-${card.id}`}>Card type</label>
            <select
              id={`inline-edit-card-type-${card.id}`}
              className="create-card-input"
              value={editCardType}
              onChange={(event) => changeEditedCardType(event.target.value as CardType)}
              disabled={saving}
            >
              {CARD_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="edit-existing-card-fields">
          {["basic", "image"].includes(editCardType) && (
            <>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-question-${card.id}`}>Question *</label>
                <textarea
                  id={`inline-edit-question-${card.id}`}
                  className="create-card-input create-card-textarea"
                  value={editFront}
                  maxLength={sopSettings.questionMaxChars}
                  onChange={(event) => setEditFront(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-answer-${card.id}`}>Answer *</label>
                <textarea
                  id={`inline-edit-answer-${card.id}`}
                  className="create-card-input create-card-textarea"
                  value={editBack}
                  maxLength={sopSettings.answerMaxChars}
                  onChange={(event) => setEditBack(event.target.value)}
                  disabled={saving}
                />
              </div>
            </>
          )}
          {editCardType === "cloze" && (
            <div className="form-group create-card-field">
              <label htmlFor={`inline-edit-cloze-${card.id}`}>Cloze text *</label>
              <textarea
                id={`inline-edit-cloze-${card.id}`}
                className="create-card-input create-card-textarea"
                value={editFront}
                maxLength={sopSettings.questionMaxChars}
                onChange={(event) => setEditFront(event.target.value)}
                disabled={saving}
              />
              <span className="create-card-hint">Put the hidden answer in [square brackets].</span>
            </div>
          )}
          {editCardType === "case_stem" && (
            <>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-case-stem-${card.id}`}>Case stem *</label>
                <textarea
                  id={`inline-edit-case-stem-${card.id}`}
                  className="create-card-input create-card-textarea"
                  value={editCaseStem}
                  maxLength={10000}
                  onChange={(event) => setEditCaseStem(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-question-${card.id}`}>Question (optional)</label>
                <textarea
                  id={`inline-edit-question-${card.id}`}
                  className="create-card-input create-card-explanation"
                  value={editFront}
                  onChange={(event) => setEditFront(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-answer-${card.id}`}>Answer *</label>
                <textarea
                  id={`inline-edit-answer-${card.id}`}
                  className="create-card-input create-card-textarea"
                  value={editBack}
                  maxLength={sopSettings.answerMaxChars}
                  onChange={(event) => setEditBack(event.target.value)}
                  disabled={saving}
                />
              </div>
            </>
          )}
          {editCardType === "flowchart" && (
            <>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-question-${card.id}`}>Question or prompt (optional)</label>
                <textarea
                  id={`inline-edit-question-${card.id}`}
                  className="create-card-input create-card-explanation"
                  value={editFront}
                  onChange={(event) => setEditFront(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field create-card-rich-field">
                <label>Flowchart *</label>
                <FlowchartEditor
                  value={editCardData.flowchart ?? { nodes: [], edges: [] }}
                  onChange={(flowchart) => setEditCardData({ flowchart })}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-answer-${card.id}`}>Answer note (optional)</label>
                <textarea
                  id={`inline-edit-answer-${card.id}`}
                  className="create-card-input create-card-explanation"
                  value={editBack}
                  onChange={(event) => setEditBack(event.target.value)}
                  disabled={saving}
                />
              </div>
            </>
          )}
          {editCardType === "table" && (
            <>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-question-${card.id}`}>Question or prompt (optional)</label>
                <textarea
                  id={`inline-edit-question-${card.id}`}
                  className="create-card-input create-card-explanation"
                  value={editFront}
                  onChange={(event) => setEditFront(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field create-card-rich-field">
                <label>Table *</label>
                <TableEditor
                  value={editCardData.table ?? { columns: ["Column 1", "Column 2"], rows: [["", ""]], source: "manual" }}
                  onChange={(table) => setEditCardData({ table })}
                  disabled={saving}
                />
              </div>
              <div className="form-group create-card-field">
                <label htmlFor={`inline-edit-answer-${card.id}`}>Answer note (optional)</label>
                <textarea
                  id={`inline-edit-answer-${card.id}`}
                  className="create-card-input create-card-explanation"
                  value={editBack}
                  onChange={(event) => setEditBack(event.target.value)}
                  disabled={saving}
                />
              </div>
            </>
          )}
          {editCardType === "image" && (
            <div className="form-group create-card-field">
              <label htmlFor={`inline-edit-image-${card.id}`}>Replace image</label>
              {card.cardType === "image" && card.imageUrl && <img className="rich-card-image-preview" src={card.imageUrl} alt="Current card" />}
              <input
                id={`inline-edit-image-${card.id}`}
                className="create-card-input"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={(event) => setEditImageFile(event.currentTarget.files?.[0] ?? null)}
                disabled={saving}
              />
            </div>
          )}
          <div className="form-group create-card-field create-card-metadata-field">
            <label htmlFor={`inline-edit-explanation-${card.id}`} className="create-card-optional-label">Explanation <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
            <textarea
              id={`inline-edit-explanation-${card.id}`}
              className="create-card-input create-card-explanation"
              value={editExplanation}
              maxLength={sopSettings.explanationMaxChars}
              onChange={(event) => setEditExplanation(event.target.value)}
              disabled={saving}
            />
          </div>
          <div className="form-group create-card-field create-card-metadata-field">
            <label htmlFor={`inline-edit-reference-${card.id}`} className="create-card-optional-label">Reference <span className="create-card-hint create-card-optional-hint">(optional)</span></label>
            <input
              id={`inline-edit-reference-${card.id}`}
              className="create-card-input"
              value={editReference}
              maxLength={2000}
              onChange={(event) => setEditReference(event.target.value)}
              placeholder="URL, textbook, or citation"
              disabled={saving}
            />
          </div>
          <div className="form-group create-card-field create-card-metadata-field">
            <label>PYT</label>
            <PyqSelector
              idPrefix={`inline-edit-${card.id}`}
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
              disabled={saving}
            />
          </div>
          <div className="form-group create-card-field">
            <label htmlFor={`inline-edit-note-${card.id}`}>Internal note</label>
            <textarea
              id={`inline-edit-note-${card.id}`}
              className="create-card-input create-card-explanation"
              value={editPersonalNote}
              onChange={(event) => setEditPersonalNote(event.target.value)}
              disabled={saving}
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
              onClick={onCancel}
              disabled={saving}
              style={{
                background: "transparent",
                color: "var(--text-secondary)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: "5px 10px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Cancel edit
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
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
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
        <div className="form-group create-card-field is-stacked">
          <label htmlFor={`inline-edit-cognitive-${card.id}`}>Cognitive Tag</label>
          <select
            id={`inline-edit-cognitive-${card.id}`}
            className="create-card-input"
            value={editCategory}
            onChange={(event) => {
              const nextCat = event.target.value as CardCategory;
              setEditCategory(nextCat);
              setEditForgetabilityProbability(String(getAutoForgetabilityProbability(nextCat, editMemoryBehaviorTag)));
            }}
            disabled={saving}
          >
            {builderConfig.cognitiveTags.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="form-group create-card-field is-stacked">
          <label id={`inline-edit-memory-label-${card.id}`}>Memory-Behavior Tags</label>
          <MemoryBehaviorTagDropdown
            labelId={`inline-edit-memory-label-${card.id}`}
            value={editMemoryBehaviorTag}
            onChange={(nextMem) => {
              setEditMemoryBehaviorTag(nextMem);
              setEditForgetabilityProbability(String(getAutoForgetabilityProbability(editCategory, nextMem)));
            }}
            options={builderConfig.memoryBehaviorTags}
            disabled={saving}
          />
        </div>
        <div className="form-group create-card-field is-stacked">
          <label>Forgetability Probability</label>
          <div className="difficulty-pills" role="radiogroup" aria-label="Forgetability Probability">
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
                  disabled={saving}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </div>
        <div className="form-group create-card-field is-stacked">
          <label htmlFor={`inline-edit-difficulty-tag-${card.id}`}>Difficulty Tags</label>
          <select
            id={`inline-edit-difficulty-tag-${card.id}`}
            className="create-card-input"
            value={editDifficultyTag}
            onChange={(event) => {
              const nextDiff = normalizeDifficultyTag(event.target.value);
              setEditDifficultyTag(nextDiff);
              setEditDifficulty(String(getAutoDifficultyLevel(nextDiff, editChallengeTag)));
            }}
            disabled={saving}
          >
            <option value="">Select difficulty tag</option>
            {builderConfig.difficultyTags.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="form-group create-card-field is-stacked">
          <label htmlFor={`inline-edit-challenge-tag-${card.id}`}>Challenge Tags</label>
          <select
            id={`inline-edit-challenge-tag-${card.id}`}
            className="create-card-input"
            value={editChallengeTag}
            onChange={(event) => {
              const nextChallenge = normalizeChallengeTag(event.target.value);
              setEditChallengeTag(nextChallenge);
              setEditDifficulty(String(getAutoDifficultyLevel(editDifficultyTag, nextChallenge)));
            }}
            disabled={saving}
          >
            <option value="">Select challenge tag</option>
            {builderConfig.challengeTags.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="form-group create-card-field is-stacked">
          <label>Difficulty</label>
          <div className="difficulty-pills" role="radiogroup" aria-label="Difficulty">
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
                  disabled={saving}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </div>
        <div className="form-group create-card-field is-stacked">
          <label id={`inline-edit-exam-rel-${card.id}`}>Exam Relevance Tags</label>
          <ExamRelevanceTagChecklist
            value={editExamRelevanceTags}
            onChange={setEditExamRelevanceTags}
            options={builderConfig.examRelevanceTags}
            labelId={`inline-edit-exam-rel-${card.id}`}
            disabled={saving}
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
              ...scopeCards.filter((c) => c.id !== card.id),
              ...crossDeckPyqCards,
            ],
            builderConfig,
          })}
        />
      </aside>
      <div className="edit-existing-card-actions">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          style={{
            background: "transparent",
            color: "var(--text-secondary)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: "8px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          style={{
            background: "var(--accent)",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            padding: "8px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {saving ? "Saving..." : "Save changes"}
        </button>
      </div>
    </div>
  );
}
