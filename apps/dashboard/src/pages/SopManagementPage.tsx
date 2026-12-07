import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CARD_FONT_FAMILIES,
  CARD_TYPE_OPTIONS,
  DEFAULT_CARD_BUILDER_CONFIG,
  DEFAULT_SOP_SETTINGS,
  getCardFontFamilyCss,
  normalizeCardBuilderConfig,
  normalizeCardTypeSopRules,
  normalizeSopEnforcement,
  type CardBuilderConfig,
  type CardFontFamily,
  type CardType,
  type ImageRevealMode,
  type SopEnforcementMode,
  type SopFieldIssue,
  type SopSettings,
} from "@flashcards/shared";
import { ArrowLeft, Plus, Search, Smartphone, Tablet, Trash2 } from "lucide-react";
import { api } from "../api";

type NumericSetting = "questionMaxChars" | "answerMaxChars" | "explanationMaxChars" | "questionMaxLineBreaks" | "endingPunctuationMinChars";
type BooleanSetting = "disallowHtml" | "checkRepeatedSpaces" | "checkPunctuationSpacing" | "requireCapitalizedStart" | "checkRepeatedWords" | "checkCommonTypos" | "requireEndingPunctuation";
type SopTab = "rules" | "builder" | "tags";
type TagSection = "cognitive" | "memory" | "difficulty" | "challenge" | "examRelevance" | "pyqExams";

const numericFields: { key: NumericSetting; label: string; description: string; min: number; max: number }[] = [
  { key: "questionMaxChars", label: "Question character limit", description: "Maximum length of the question or cloze text.", min: 1, max: 5000 },
  { key: "answerMaxChars", label: "Answer character limit", description: "Maximum length of the answer.", min: 1, max: 5000 },
  { key: "explanationMaxChars", label: "Explanation character limit", description: "Maximum length of the optional explanation.", min: 0, max: 5000 },
  { key: "questionMaxLineBreaks", label: "Question line breaks", description: "Maximum number of line breaks allowed in a question.", min: 0, max: 20 },
  { key: "endingPunctuationMinChars", label: "Long-text punctuation threshold", description: "Text longer than this must end with punctuation when that check is enabled.", min: 1, max: 1000 },
];

const booleanFields: { key: BooleanSetting; label: string; description: string }[] = [
  { key: "disallowHtml", label: "Disallow HTML tags", description: "Prevent HTML in question and answer fields." },
  { key: "checkRepeatedSpaces", label: "Check repeated spaces", description: "Reject accidental double spaces." },
  { key: "checkPunctuationSpacing", label: "Check punctuation spacing", description: "Reject spaces before punctuation marks." },
  { key: "requireCapitalizedStart", label: "Require a capitalized start", description: "Require each non-empty field to start with a capital letter." },
  { key: "checkRepeatedWords", label: "Check repeated words", description: "Flag consecutive repeated words." },
  { key: "checkCommonTypos", label: "Check common spelling mistakes", description: "Flag known common misspellings." },
  { key: "requireEndingPunctuation", label: "Require ending punctuation for long text", description: "Apply the threshold above to questions, answers, and explanations." },
];

const tagSections: { key: TagSection; label: string }[] = [
  { key: "cognitive", label: "Cognitive Tags" },
  { key: "memory", label: "Memory-Behavior Tags" },
  { key: "difficulty", label: "Difficulty Tags" },
  { key: "challenge", label: "Challenge Tags" },
  { key: "examRelevance", label: "Exam Relevance Tags" },
  { key: "pyqExams", label: "PYT Exams" },
];

function slugifyTagValue(label: string, upper = false): string {
  const cleaned = label
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .replace(/\s+/g, upper ? "_" : "-");
  return upper ? cleaned.toUpperCase() : cleaned.toLowerCase();
}

function makeUniqueSlug(baseLabel: string, existingValues: string[], upper = false): string {
  const base = slugifyTagValue(baseLabel, upper) || (upper ? "CUSTOM_ITEM" : "custom-tag");
  if (!existingValues.includes(base)) return base;
  let counter = 2;
  while (existingValues.includes(`${base}${upper ? "_" : "-"}${counter}`)) {
    counter += 1;
  }
  return `${base}${upper ? "_" : "-"}${counter}`;
}

export function SopManagementPage() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<SopSettings>(DEFAULT_SOP_SETTINGS);
  const [activeTab, setActiveTab] = useState<SopTab>("rules");
  const [activeTagSection, setActiveTagSection] = useState<TagSection>("cognitive");
  const [newLabel, setNewLabel] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newNumberParam, setNewNumberParam] = useState("2");
  const [newHasMonths, setNewHasMonths] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<{
    totalCards: number;
    nonCompliantCount: number;
    items: Array<{
      cardId: string;
      deckId: string;
      deckTitle: string;
      subject: string;
      cardType: CardType;
      front: string;
      issues: SopFieldIssue[];
    }>;
  } | null>(null);
  const [previewDevice, setPreviewDevice] = useState<"phone" | "tablet">("phone");

  const builderConfig: CardBuilderConfig = normalizeCardBuilderConfig(settings.builderConfig);
  const cardTypeRules = normalizeCardTypeSopRules(builderConfig.cardTypeRules);
  const enforcement = normalizeSopEnforcement(builderConfig.enforcement);

  useEffect(() => {
    api.sopSettings()
      .then((loaded) => setSettings({
        ...loaded,
        builderConfig: normalizeCardBuilderConfig(loaded.builderConfig),
      }))
      .catch((e: any) => setError(`Could not load SOP settings: ${e.message}`))
      .finally(() => setLoading(false));
  }, []);

  function updateBuilderConfig(updater: (current: CardBuilderConfig) => CardBuilderConfig) {
    setSettings((current) => ({
      ...current,
      builderConfig: updater(normalizeCardBuilderConfig(current.builderConfig)),
    }));
  }

  function resetAddInputs(section: TagSection) {
    setActiveTagSection(section);
    setNewLabel("");
    setNewDescription("");
    setNewHasMonths(false);
    if (section === "memory" || section === "challenge") setNewNumberParam("1");
    else if (section === "examRelevance") setNewNumberParam("7");
    else setNewNumberParam("2");
  }

  function addTagItem() {
    const label = newLabel.trim();
    if (!label) return;
    const numeric = Number(newNumberParam);

    updateBuilderConfig((cfg) => {
      if (activeTagSection === "cognitive") {
        const value = makeUniqueSlug(label, cfg.cognitiveTags.map((t) => t.value));
        return {
          ...cfg,
          cognitiveTags: [
            ...cfg.cognitiveTags,
            {
              value,
              label,
              description: newDescription.trim(),
              defaultForgetability: Math.max(0, Math.min(4, Number.isFinite(numeric) ? numeric : 2)),
            },
          ],
        };
      }
      if (activeTagSection === "memory") {
        const value = makeUniqueSlug(label, cfg.memoryBehaviorTags.map((t) => t.value));
        return {
          ...cfg,
          memoryBehaviorTags: [
            ...cfg.memoryBehaviorTags,
            {
              value,
              label,
              description: newDescription.trim(),
              forgetabilityDelta: Math.max(-4, Math.min(4, Number.isFinite(numeric) ? numeric : 1)),
            },
          ],
        };
      }
      if (activeTagSection === "difficulty") {
        const value = makeUniqueSlug(label, cfg.difficultyTags.map((t) => t.value));
        return {
          ...cfg,
          difficultyTags: [
            ...cfg.difficultyTags,
            {
              value,
              label,
              defaultDifficulty: Math.max(0, Math.min(4, Number.isFinite(numeric) ? numeric : 2)),
            },
          ],
        };
      }
      if (activeTagSection === "challenge") {
        const value = makeUniqueSlug(label, cfg.challengeTags.map((t) => t.value));
        return {
          ...cfg,
          challengeTags: [
            ...cfg.challengeTags,
            {
              value,
              label,
              description: newDescription.trim(),
              difficultyDelta: Math.max(-2, Math.min(4, Number.isFinite(numeric) ? numeric : 1)),
            },
          ],
        };
      }
      if (activeTagSection === "examRelevance") {
        const value = makeUniqueSlug(label, cfg.examRelevanceTags.map((t) => t.value));
        return {
          ...cfg,
          examRelevanceTags: [
            ...cfg.examRelevanceTags,
            {
              value,
              label,
              repeatWeight: Math.max(0, Math.min(30, Number.isFinite(numeric) ? numeric : 7)),
            },
          ],
        };
      }
      const value = makeUniqueSlug(label, cfg.pyqExams.map((e) => e.value), true);
      return {
        ...cfg,
        pyqExams: [
          ...cfg.pyqExams,
          { value, label, hasMonths: newHasMonths },
        ],
      };
    });

    setNewLabel("");
    setNewDescription("");
    setNewHasMonths(false);
  }

  async function saveSettings() {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const saved = await api.updateSopSettings({
        ...settings,
        builderConfig,
      });
      setSettings({
        ...saved,
        builderConfig: normalizeCardBuilderConfig(saved.builderConfig),
      });
      setSuccess("SOP & Card Builder settings saved. They now apply to card creation and edits.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "7px 10px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg)",
    color: "var(--text)",
    fontSize: 13,
  };
  const sectionCardStyle: React.CSSProperties = {
    marginBottom: 12,
    padding: "16px 18px",
  };
  const sectionTitleStyle: React.CSSProperties = {
    fontSize: 15,
    fontWeight: 700,
    marginBottom: 10,
    color: "var(--text)",
  };
  const checkboxGridStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: "10px 18px",
  };
  const checkboxTitleStyle: React.CSSProperties = {
    display: "block",
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text)",
  };
  const helperTextStyle: React.CSSProperties = {
    display: "block",
    fontSize: 11.5,
    lineHeight: 1.35,
    color: "var(--text-tertiary)",
    marginTop: 2,
  };
  const buttonStyle: React.CSSProperties = {
    background: "var(--accent)",
    color: "#fff",
    border: 0,
    borderRadius: 8,
    padding: "10px 16px",
    fontWeight: 700,
    cursor: "pointer",
  };
  const tabButtonStyle = (active: boolean): React.CSSProperties => ({
    padding: "8px 14px",
    borderRadius: 8,
    border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
    background: active ? "var(--accent-subtle)" : "var(--bg-card)",
    color: active ? "var(--accent-hover)" : "var(--text-secondary)",
    fontWeight: active ? 700 : 600,
    fontSize: 13,
    cursor: "pointer",
  });

  return (
    <div>
      <div className="page-header" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button
          type="button"
          onClick={() => navigate("/content/decks")}
          aria-label="Back to Deck Pipeline"
          title="Back to Deck Pipeline"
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
        <h1 style={{ margin: 0 }}>Manage SOP</h1>
      </div>

      {(error || success) && (
        <div style={{ marginBottom: 16, padding: "12px 14px", borderRadius: 8, border: `1px solid ${error ? "var(--red)" : "var(--green)"}`, background: error ? "rgba(239,68,68,.08)" : "rgba(16,185,129,.08)", color: error ? "var(--red)" : "var(--green)", fontSize: 14 }}>
          {error || success}
        </div>
      )}

      {loading ? (
        <section className="card">Loading SOP settings…</section>
      ) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }} role="tablist" aria-label="Manage SOP sections">
            <button type="button" role="tab" aria-selected={activeTab === "rules"} style={tabButtonStyle(activeTab === "rules")} onClick={() => setActiveTab("rules")}>
              Writing Rules &amp; Limits
            </button>
            <button type="button" role="tab" aria-selected={activeTab === "builder"} style={tabButtonStyle(activeTab === "builder")} onClick={() => setActiveTab("builder")}>
              Builder Controls &amp; Scoring
            </button>
            <button type="button" role="tab" aria-selected={activeTab === "tags"} style={tabButtonStyle(activeTab === "tags")} onClick={() => setActiveTab("tags")}>
              Tags &amp; PYT Options
            </button>
          </div>

          {activeTab === "rules" && (
            <>
              <section className="card" style={sectionCardStyle}>
                <h2 style={sectionTitleStyle}>Enforcement &amp; Auto-Correction</h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "8px 14px", marginBottom: 10 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-enforcement-mode">Enforcement behavior</label>
                    <select
                      id="sop-enforcement-mode"
                      value={enforcement.mode}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        enforcement: { ...normalizeSopEnforcement(cfg.enforcement), mode: event.target.value as SopEnforcementMode },
                      }))}
                      style={inputStyle}
                    >
                      <option value="block">Hard blocker (prevent saving invalid cards)</option>
                      <option value="warn">Soft warning (show badge, allow saving)</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-min-ref-chars">Min reference length (chars)</label>
                    <input
                      id="sop-min-ref-chars"
                      type="number"
                      min={0}
                      max={100}
                      value={enforcement.minReferenceChars}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        enforcement: { ...normalizeSopEnforcement(cfg.enforcement), minReferenceChars: Number(event.target.value) || 0 },
                      }))}
                      style={inputStyle}
                    />
                    <small style={helperTextStyle}>Applies when Require Reference is enabled.</small>
                  </div>
                </div>
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", marginBottom: 10 }}>
                  <input
                    type="checkbox"
                    checked={enforcement.autoCorrectOnBlurOrSave}
                    onChange={(event) => updateBuilderConfig((cfg) => ({
                      ...cfg,
                      enforcement: { ...normalizeSopEnforcement(cfg.enforcement), autoCorrectOnBlurOrSave: event.target.checked },
                    }))}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong style={checkboxTitleStyle}>Auto-correct punctuation, grammar, spacing &amp; typos</strong>
                    <small style={helperTextStyle}>Automatically fixes double spaces, punctuation spacing, repeated words, capitalization, and common typos on blur and save.</small>
                  </span>
                </label>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="sop-medical-exceptions">Medical / Scientific exception terms (comma-separated)</label>
                  <input
                    id="sop-medical-exceptions"
                    type="text"
                    value={enforcement.medicalExceptionTerms.join(", ")}
                    onChange={(event) => {
                      const terms = event.target.value.split(",").map((t) => t.trim()).filter(Boolean);
                      updateBuilderConfig((cfg) => ({
                        ...cfg,
                        enforcement: { ...normalizeSopEnforcement(cfg.enforcement), medicalExceptionTerms: terms },
                      }));
                    }}
                    placeholder="pH, mRNA, cAMP, e.g., i.e., t(14;18)"
                    style={inputStyle}
                  />
                  <small style={helperTextStyle}>Exempts terms from capitalization and ending-punctuation checks.</small>
                </div>
              </section>

              <section className="card" style={sectionCardStyle}>
                <h2 style={sectionTitleStyle}>Content &amp; Card-Type Limits</h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))", gap: "8px 14px", marginBottom: 12 }}>
                  {numericFields.map((field) => (
                    <div className="form-group" style={{ marginBottom: 0 }} key={field.key}>
                      <label htmlFor={`sop-${field.key}`}>{field.label}</label>
                      <input
                        id={`sop-${field.key}`}
                        type="number"
                        min={field.min}
                        max={field.max}
                        step={1}
                        value={settings[field.key]}
                        onChange={(event) => setSettings((current) => ({ ...current, [field.key]: Number(event.target.value) }))}
                        style={inputStyle}
                      />
                      <small style={helperTextStyle}>{field.description}</small>
                    </div>
                  ))}
                </div>
                <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))", gap: "8px 14px", marginBottom: 10 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-image-max-masks">Image: Max masks</label>
                    <input
                      id="sop-image-max-masks"
                      type="number"
                      min={1}
                      max={20}
                      value={cardTypeRules.imageMaxMasks}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), imageMaxMasks: Number(event.target.value) || 8 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-image-reveal-mode">Image: Default reveal mode</label>
                    <select
                      id="sop-image-reveal-mode"
                      value={cardTypeRules.imageDefaultRevealMode}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), imageDefaultRevealMode: event.target.value as ImageRevealMode },
                      }))}
                      style={inputStyle}
                    >
                      <option value="single">Tap mask (single answer)</option>
                      <option value="all">Reveal all at once</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-cloze-max-blanks">Cloze: Max blanks</label>
                    <input
                      id="sop-cloze-max-blanks"
                      type="number"
                      min={1}
                      max={10}
                      value={cardTypeRules.clozeMaxBlanks}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), clozeMaxBlanks: Number(event.target.value) || 3 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-case-max-chars">Case Stem: Max chars</label>
                    <input
                      id="sop-case-max-chars"
                      type="number"
                      min={200}
                      max={5000}
                      step={50}
                      value={cardTypeRules.caseStemMaxChars}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), caseStemMaxChars: Number(event.target.value) || 1200 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-table-max-rows">Table: Max rows</label>
                    <input
                      id="sop-table-max-rows"
                      type="number"
                      min={2}
                      max={15}
                      value={cardTypeRules.tableMaxRows}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), tableMaxRows: Number(event.target.value) || 6 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-table-max-cols">Table: Max columns</label>
                    <input
                      id="sop-table-max-cols"
                      type="number"
                      min={2}
                      max={10}
                      value={cardTypeRules.tableMaxCols}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), tableMaxCols: Number(event.target.value) || 4 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="sop-flow-max-nodes">Flowchart: Max nodes</label>
                    <input
                      id="sop-flow-max-nodes"
                      type="number"
                      min={2}
                      max={20}
                      value={cardTypeRules.flowchartMaxNodes}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), flowchartMaxNodes: Number(event.target.value) || 8 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                </div>
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={cardTypeRules.imageRequireAtLeastOneMask}
                    onChange={(event) => updateBuilderConfig((cfg) => ({
                      ...cfg,
                      cardTypeRules: { ...normalizeCardTypeSopRules(cfg.cardTypeRules), imageRequireAtLeastOneMask: event.target.checked },
                    }))}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong style={checkboxTitleStyle}>Require at least 1 mask on Image Occlusion cards</strong>
                    <small style={helperTextStyle}>Prevents saving image cards without any masked region when occlusion is enabled.</small>
                  </span>
                </label>
              </section>

              <section className="card" style={sectionCardStyle}>
                <h2 style={sectionTitleStyle}>Writing checks</h2>
                <div style={checkboxGridStyle}>
                  {booleanFields.map((field) => (
                    <label key={field.key} style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={settings[field.key]}
                        onChange={(event) => setSettings((current) => ({ ...current, [field.key]: event.target.checked }))}
                        style={{ marginTop: 3 }}
                      />
                      <span>
                        <strong style={checkboxTitleStyle}>{field.label}</strong>
                        <small style={helperTextStyle}>{field.description}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="card" style={sectionCardStyle}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <h2 style={{ ...sectionTitleStyle, marginBottom: 2 }}>Bulk SOP Audit</h2>
                    <small style={helperTextStyle}>Scan existing cards across all decks against the saved SOP rules.</small>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={auditLoading}
                    onClick={async () => {
                      setAuditLoading(true);
                      setError("");
                      try {
                        const res = await api.sopAudit();
                        setAuditResult(res);
                      } catch (e: any) {
                        setError(e?.message || "Failed to run SOP audit");
                      } finally {
                        setAuditLoading(false);
                      }
                    }}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <Search size={14} aria-hidden="true" />
                    <span>{auditLoading ? "Scanning…" : "Scan existing decks"}</span>
                  </button>
                </div>
                {auditResult && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10, color: auditResult.nonCompliantCount === 0 ? "var(--green, #16a34a)" : "var(--text)" }}>
                      Scanned {auditResult.totalCards} cards — {auditResult.nonCompliantCount} need SOP attention.
                    </div>
                    {auditResult.items.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
                        {auditResult.items.map((item) => (
                          <div
                            key={item.cardId}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 12,
                              padding: "10px 12px",
                              borderRadius: 8,
                              border: "1px solid var(--border)",
                              background: "var(--surface)",
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {item.front}
                              </div>
                              <div style={{ fontSize: 11.5, color: "var(--text-tertiary)", marginTop: 2 }}>
                                {item.deckTitle} · {item.cardType} · {item.issues.map((i) => i.message).slice(0, 2).join(" | ")}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ flexShrink: 0, fontSize: 12, padding: "5px 10px" }}
                              onClick={() => navigate(`/content/create?deckId=${encodeURIComponent(item.deckId)}&editCardId=${encodeURIComponent(item.cardId)}`)}
                            >
                              Fix in Card Builder
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === "builder" && (
            <>
              <section className="card" style={{ marginBottom: 18 }}>
                <h2 style={{ fontSize: 17, marginBottom: 8 }}>Enabled Card Types</h2>
                <p style={{ color: "var(--text-tertiary)", fontSize: 13, marginBottom: 12 }}>
                  Control which card formats creators can pick in Card Builder. At least one format must remain enabled.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  {CARD_TYPE_OPTIONS.map((option) => {
                    const checked = builderConfig.enabledCardTypes.includes(option.value);
                    return (
                      <label
                        key={option.value}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 12px",
                          borderRadius: 8,
                          border: `1px solid ${checked ? "var(--accent)" : "var(--border)"}`,
                          background: checked ? "var(--accent-subtle)" : "var(--bg)",
                          cursor: "pointer",
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            const nextChecked = event.target.checked;
                            updateBuilderConfig((cfg) => {
                              if (!nextChecked && cfg.enabledCardTypes.length <= 1) return cfg;
                              const nextTypes: CardType[] = nextChecked
                                ? [...new Set([...cfg.enabledCardTypes, option.value])]
                                : cfg.enabledCardTypes.filter((t) => t !== option.value);
                              return { ...cfg, enabledCardTypes: nextTypes };
                            });
                          }}
                        />
                        {option.label}
                      </label>
                    );
                  })}
                </div>
              </section>

              <section className="card" style={sectionCardStyle}>
                <h2 style={sectionTitleStyle}>Authoring Requirements &amp; Features</h2>
                <div style={checkboxGridStyle}>
                  {[
                    { key: "requireReference" as const, label: "Require Reference", description: "Require a textbook, guideline, or URL citation before saving a card." },
                    { key: "requireExplanation" as const, label: "Require Explanation", description: "Require an explanation on every card." },
                    { key: "requireDifficultyTag" as const, label: "Require Difficulty Tag", description: "Require creators to pick a Difficulty Tag before saving." },
                    { key: "enableDuplicateWarning" as const, label: "Enable Duplicate-Card Warning", description: "Warn creators when a similar question already exists in the topic or deck." },
                    { key: "enableImageOcclusion" as const, label: "Enable Image Occlusion", description: "Show drag-to-mask occlusion controls on Image cards." },
                  ].map((item) => (
                    <label key={item.key} style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={builderConfig[item.key]}
                        onChange={(event) => updateBuilderConfig((cfg) => ({ ...cfg, [item.key]: event.target.checked }))}
                        style={{ marginTop: 3 }}
                      />
                      <span>
                        <strong style={checkboxTitleStyle}>{item.label}</strong>
                        <small style={helperTextStyle}>{item.description}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="card" style={sectionCardStyle}>
                <h2 style={sectionTitleStyle}>Typography &amp; Fixed Rich-Media Frame</h2>
                <p style={{ ...helperTextStyle, marginBottom: 12 }}>
                  Lock a uniform font, text scale, and fixed {builderConfig.visualStyle.richMediaFrameHeight}px container across Card Builder and Card Preview so every card looks consistent.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: 14, marginBottom: 14 }}>
                  <div className="form-group">
                    <label htmlFor="sop-font-family">Card font family</label>
                    <select
                      id="sop-font-family"
                      value={builderConfig.visualStyle.fontFamily}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, fontFamily: event.target.value as CardFontFamily },
                      }))}
                      style={inputStyle}
                    >
                      {CARD_FONT_FAMILIES.map((font) => (
                        <option key={font.value} value={font.value}>{font.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-q-font-size">Question font size (px)</label>
                    <input
                      id="sop-q-font-size"
                      type="number"
                      min={12}
                      max={28}
                      value={builderConfig.visualStyle.questionFontSize}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, questionFontSize: Number(event.target.value) || 16 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-a-font-size">Answer font size (px)</label>
                    <input
                      id="sop-a-font-size"
                      type="number"
                      min={12}
                      max={26}
                      value={builderConfig.visualStyle.answerFontSize}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, answerFontSize: Number(event.target.value) || 15 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-exp-font-size">Explanation font size (px)</label>
                    <input
                      id="sop-exp-font-size"
                      type="number"
                      min={11}
                      max={22}
                      value={builderConfig.visualStyle.explanationFontSize}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, explanationFontSize: Number(event.target.value) || 13 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-media-font-size">Table / Flowchart text (px)</label>
                    <input
                      id="sop-media-font-size"
                      type="number"
                      min={10}
                      max={20}
                      value={builderConfig.visualStyle.richMediaFontSize}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, richMediaFontSize: Number(event.target.value) || 12 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-line-height">Line height</label>
                    <input
                      id="sop-line-height"
                      type="number"
                      min={1.15}
                      max={2.0}
                      step={0.05}
                      value={builderConfig.visualStyle.lineHeight}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, lineHeight: Number(event.target.value) || 1.45 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-media-frame-height">Fixed Image/Table/Flow height (px)</label>
                    <input
                      id="sop-media-frame-height"
                      type="number"
                      min={220}
                      max={560}
                      step={10}
                      value={builderConfig.visualStyle.richMediaFrameHeight}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        visualStyle: { ...cfg.visualStyle, richMediaFrameHeight: Number(event.target.value) || 320 },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                </div>
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={builderConfig.visualStyle.normalizePastedText}
                    onChange={(event) => updateBuilderConfig((cfg) => ({
                      ...cfg,
                      visualStyle: { ...cfg.visualStyle, normalizePastedText: event.target.checked },
                    }))}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong style={{ display: "block", fontSize: 14 }}>Normalize pasted text</strong>
                    <small style={{ color: "var(--text-tertiary)" }}>Strip custom formatting, non-breaking spaces, and extra tabs when pasting into Question, Answer, Explanation, or Table cells.</small>
                  </span>
                </label>

                <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 13.5, color: "var(--text-secondary)" }}>Live Study View Preview</strong>
                    <div className="card-preview-device-toggle" role="group" aria-label="Live SOP preview device size">
                      <button
                        type="button"
                        aria-pressed={previewDevice === "phone"}
                        className={`card-preview-device-btn${previewDevice === "phone" ? " is-active" : ""}`}
                        onClick={() => setPreviewDevice("phone")}
                      >
                        <Smartphone size={13} aria-hidden="true" />
                        <span>Phone</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={previewDevice === "tablet"}
                        className={`card-preview-device-btn${previewDevice === "tablet" ? " is-active" : ""}`}
                        onClick={() => setPreviewDevice("tablet")}
                      >
                        <Tablet size={13} aria-hidden="true" />
                        <span>Tablet</span>
                      </button>
                    </div>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      maxWidth: previewDevice === "phone" ? 380 : 620,
                      margin: "0 auto",
                      padding: 18,
                      borderRadius: 16,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      fontFamily: getCardFontFamilyCss(builderConfig.visualStyle.fontFamily),
                      lineHeight: builderConfig.visualStyle.lineHeight,
                      transition: "max-width 0.18s ease",
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-tertiary)", marginBottom: 6 }}>
                      Question
                    </div>
                    <div style={{ fontSize: builderConfig.visualStyle.questionFontSize, fontWeight: 600, color: "var(--text)", marginBottom: 12 }}>
                      Which tumor marker is most specific for medullary thyroid carcinoma?
                    </div>
                    <div
                      style={{
                        height: Math.min(builderConfig.visualStyle.richMediaFrameHeight, 220),
                        borderRadius: 10,
                        border: "1px dashed var(--border)",
                        background: "var(--surface)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: builderConfig.visualStyle.richMediaFontSize,
                        color: "var(--text-tertiary)",
                        marginBottom: 12,
                      }}
                    >
                      <span>Fixed Media Frame ({builderConfig.visualStyle.richMediaFrameHeight}px in study view)</span>
                    </div>
                    <div style={{ paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 4 }}>
                        Answer
                      </div>
                      <div style={{ fontSize: builderConfig.visualStyle.answerFontSize, fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>
                        Calcitonin (with CEA used for follow-up).
                      </div>
                      <div style={{ fontSize: builderConfig.visualStyle.explanationFontSize, color: "var(--text-secondary)" }}>
                        Parafollicular C-cells secrete calcitonin; RET proto-oncogene mutation is associated with MEN 2A/2B.
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="card" style={{ marginBottom: 18 }}>
                <h2 style={{ fontSize: 17, marginBottom: 12 }}>PYT &amp; Repeat Probability Thresholds</h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                  <div className="form-group">
                    <label htmlFor="sop-pyq-min-year">PYT minimum year</label>
                    <input
                      id="sop-pyq-min-year"
                      type="number"
                      min={1970}
                      max={new Date().getFullYear()}
                      value={builderConfig.pyqMinYear}
                      onChange={(event) => updateBuilderConfig((cfg) => ({ ...cfg, pyqMinYear: Number(event.target.value) || 2015 }))}
                      style={inputStyle}
                    />
                    <small style={{ color: "var(--text-tertiary)" }}>Earliest year shown in the PYT Year dropdown.</small>
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-repeat-t1">Repeat Level 1 max (0–100)</label>
                    <input
                      id="sop-repeat-t1"
                      type="number"
                      min={0}
                      max={100}
                      value={builderConfig.repeatLevelThresholds[0]}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        repeatLevelThresholds: [Number(event.target.value), cfg.repeatLevelThresholds[1], cfg.repeatLevelThresholds[2]],
                      }))}
                      style={inputStyle}
                    />
                    <small style={{ color: "var(--text-tertiary)" }}>Scores &le; this map to Level 1 (default 20).</small>
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-repeat-t2">Repeat Level 2 max (0–100)</label>
                    <input
                      id="sop-repeat-t2"
                      type="number"
                      min={0}
                      max={100}
                      value={builderConfig.repeatLevelThresholds[1]}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        repeatLevelThresholds: [cfg.repeatLevelThresholds[0], Number(event.target.value), cfg.repeatLevelThresholds[2]],
                      }))}
                      style={inputStyle}
                    />
                    <small style={{ color: "var(--text-tertiary)" }}>Scores &le; this map to Level 2 (default 45).</small>
                  </div>
                  <div className="form-group">
                    <label htmlFor="sop-repeat-t3">Repeat Level 3 max (0–100)</label>
                    <input
                      id="sop-repeat-t3"
                      type="number"
                      min={0}
                      max={100}
                      value={builderConfig.repeatLevelThresholds[2]}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        repeatLevelThresholds: [cfg.repeatLevelThresholds[0], cfg.repeatLevelThresholds[1], Number(event.target.value)],
                      }))}
                      style={inputStyle}
                    />
                    <small style={{ color: "var(--text-tertiary)" }}>Scores &le; this map to Level 3; above maps to 4 (default 60).</small>
                  </div>
                </div>
              </section>
            </>
          )}

          {activeTab === "tags" && (
            <section className="card" style={{ marginBottom: 18 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
                {tagSections.map((section) => (
                  <button
                    key={section.key}
                    type="button"
                    style={tabButtonStyle(activeTagSection === section.key)}
                    onClick={() => resetAddInputs(section.key)}
                  >
                    {section.label}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: activeTagSection === "cognitive" || activeTagSection === "memory" || activeTagSection === "challenge"
                    ? "minmax(150px, 1fr) minmax(200px, 1.4fr) 120px auto"
                    : "minmax(180px, 1fr) 150px auto",
                  gap: 8,
                  alignItems: "end",
                  marginBottom: 16,
                  padding: 12,
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--bg)",
                }}
              >
                <div>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>New label</label>
                  <input
                    style={inputStyle}
                    placeholder={activeTagSection === "pyqExams" ? "e.g. NEXT" : "e.g. Case Vignette"}
                    value={newLabel}
                    onChange={(event) => setNewLabel(event.target.value)}
                  />
                </div>
                {(activeTagSection === "cognitive" || activeTagSection === "memory" || activeTagSection === "challenge") && (
                  <div>
                    <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Description</label>
                    <input
                      style={inputStyle}
                      placeholder="Short creator guidance"
                      value={newDescription}
                      onChange={(event) => setNewDescription(event.target.value)}
                    />
                  </div>
                )}
                {activeTagSection === "pyqExams" ? (
                  <label style={{ display: "flex", alignItems: "center", gap: 6, height: 36, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={newHasMonths}
                      onChange={(event) => setNewHasMonths(event.target.checked)}
                    />
                    May / Nov months
                  </label>
                ) : (
                  <div>
                    <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      {activeTagSection === "cognitive" && "Base Forget (0–4)"}
                      {activeTagSection === "memory" && "Forget Delta (-4..4)"}
                      {activeTagSection === "difficulty" && "Base Diff (0–4)"}
                      {activeTagSection === "challenge" && "Diff Delta (-2..4)"}
                      {activeTagSection === "examRelevance" && "Repeat Wt (0–30)"}
                    </label>
                    <input
                      type="number"
                      style={inputStyle}
                      value={newNumberParam}
                      onChange={(event) => setNewNumberParam(event.target.value)}
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={addTagItem}
                  disabled={!newLabel.trim()}
                  style={{ ...buttonStyle, display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", opacity: newLabel.trim() ? 1 : 0.5 }}
                >
                  <Plus size={14} /> Add
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {activeTagSection === "cognitive" && builderConfig.cognitiveTags.map((tag, index) => (
                  <div key={tag.value} style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1fr) minmax(180px, 1.5fr) 90px auto", gap: 8, alignItems: "center" }}>
                    <input
                      style={inputStyle}
                      value={tag.label}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cognitiveTags: cfg.cognitiveTags.map((item, idx) => idx === index ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                    <input
                      style={inputStyle}
                      value={tag.description}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cognitiveTags: cfg.cognitiveTags.map((item, idx) => idx === index ? { ...item, description: event.target.value } : item),
                      }))}
                    />
                    <input
                      type="number"
                      min={0}
                      max={4}
                      style={inputStyle}
                      value={tag.defaultForgetability}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cognitiveTags: cfg.cognitiveTags.map((item, idx) => idx === index ? { ...item, defaultForgetability: Math.max(0, Math.min(4, Number(event.target.value) || 0)) } : item),
                      }))}
                    />
                    <button
                      type="button"
                      disabled={builderConfig.cognitiveTags.length <= 1}
                      onClick={() => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        cognitiveTags: cfg.cognitiveTags.filter((_, idx) => idx !== index),
                      }))}
                      aria-label={`Remove ${tag.label}`}
                      style={{ padding: 8, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", cursor: builderConfig.cognitiveTags.length <= 1 ? "not-allowed" : "pointer", opacity: builderConfig.cognitiveTags.length <= 1 ? 0.4 : 1 }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}

                {activeTagSection === "memory" && builderConfig.memoryBehaviorTags.map((tag, index) => (
                  <div key={tag.value} style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1fr) minmax(180px, 1.5fr) 90px auto", gap: 8, alignItems: "center" }}>
                    <input
                      style={inputStyle}
                      value={tag.label}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        memoryBehaviorTags: cfg.memoryBehaviorTags.map((item, idx) => idx === index ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                    <input
                      style={inputStyle}
                      value={tag.description}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        memoryBehaviorTags: cfg.memoryBehaviorTags.map((item, idx) => idx === index ? { ...item, description: event.target.value } : item),
                      }))}
                    />
                    <input
                      type="number"
                      min={-4}
                      max={4}
                      style={inputStyle}
                      value={tag.forgetabilityDelta}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        memoryBehaviorTags: cfg.memoryBehaviorTags.map((item, idx) => idx === index ? { ...item, forgetabilityDelta: Math.max(-4, Math.min(4, Number(event.target.value) || 0)) } : item),
                      }))}
                    />
                    <button
                      type="button"
                      onClick={() => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        memoryBehaviorTags: cfg.memoryBehaviorTags.filter((_, idx) => idx !== index),
                      }))}
                      aria-label={`Remove ${tag.label}`}
                      style={{ padding: 8, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", cursor: "pointer" }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}

                {activeTagSection === "difficulty" && builderConfig.difficultyTags.map((tag, index) => (
                  <div key={tag.value} style={{ display: "grid", gridTemplateColumns: "minmax(180px, 1fr) 100px auto", gap: 8, alignItems: "center" }}>
                    <input
                      style={inputStyle}
                      value={tag.label}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        difficultyTags: cfg.difficultyTags.map((item, idx) => idx === index ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                    <input
                      type="number"
                      min={0}
                      max={4}
                      style={inputStyle}
                      value={tag.defaultDifficulty}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        difficultyTags: cfg.difficultyTags.map((item, idx) => idx === index ? { ...item, defaultDifficulty: Math.max(0, Math.min(4, Number(event.target.value) || 0)) } : item),
                      }))}
                    />
                    <button
                      type="button"
                      onClick={() => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        difficultyTags: cfg.difficultyTags.filter((_, idx) => idx !== index),
                      }))}
                      aria-label={`Remove ${tag.label}`}
                      style={{ padding: 8, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", cursor: "pointer" }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}

                {activeTagSection === "challenge" && builderConfig.challengeTags.map((tag, index) => (
                  <div key={tag.value} style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1fr) minmax(180px, 1.5fr) 90px auto", gap: 8, alignItems: "center" }}>
                    <input
                      style={inputStyle}
                      value={tag.label}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        challengeTags: cfg.challengeTags.map((item, idx) => idx === index ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                    <input
                      style={inputStyle}
                      value={tag.description}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        challengeTags: cfg.challengeTags.map((item, idx) => idx === index ? { ...item, description: event.target.value } : item),
                      }))}
                    />
                    <input
                      type="number"
                      min={-2}
                      max={4}
                      style={inputStyle}
                      value={tag.difficultyDelta}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        challengeTags: cfg.challengeTags.map((item, idx) => idx === index ? { ...item, difficultyDelta: Math.max(-2, Math.min(4, Number(event.target.value) || 0)) } : item),
                      }))}
                    />
                    <button
                      type="button"
                      onClick={() => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        challengeTags: cfg.challengeTags.filter((_, idx) => idx !== index),
                      }))}
                      aria-label={`Remove ${tag.label}`}
                      style={{ padding: 8, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", cursor: "pointer" }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}

                {activeTagSection === "examRelevance" && builderConfig.examRelevanceTags.map((tag, index) => (
                  <div key={tag.value} style={{ display: "grid", gridTemplateColumns: "minmax(180px, 1fr) 100px auto", gap: 8, alignItems: "center" }}>
                    <input
                      style={inputStyle}
                      value={tag.label}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        examRelevanceTags: cfg.examRelevanceTags.map((item, idx) => idx === index ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                    <input
                      type="number"
                      min={0}
                      max={30}
                      style={inputStyle}
                      value={tag.repeatWeight}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        examRelevanceTags: cfg.examRelevanceTags.map((item, idx) => idx === index ? { ...item, repeatWeight: Math.max(0, Math.min(30, Number(event.target.value) || 0)) } : item),
                      }))}
                    />
                    <button
                      type="button"
                      onClick={() => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        examRelevanceTags: cfg.examRelevanceTags.filter((_, idx) => idx !== index),
                      }))}
                      aria-label={`Remove ${tag.label}`}
                      style={{ padding: 8, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", cursor: "pointer" }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}

                {activeTagSection === "pyqExams" && builderConfig.pyqExams.map((exam, index) => (
                  <div key={exam.value} style={{ display: "grid", gridTemplateColumns: "minmax(180px, 1fr) 150px auto", gap: 8, alignItems: "center" }}>
                    <input
                      style={inputStyle}
                      value={exam.label}
                      onChange={(event) => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        pyqExams: cfg.pyqExams.map((item, idx) => idx === index ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(exam.hasMonths)}
                        onChange={(event) => updateBuilderConfig((cfg) => ({
                          ...cfg,
                          pyqExams: cfg.pyqExams.map((item, idx) => idx === index ? { ...item, hasMonths: event.target.checked } : item),
                        }))}
                      />
                      May / Nov months
                    </label>
                    <button
                      type="button"
                      disabled={builderConfig.pyqExams.length <= 1}
                      onClick={() => updateBuilderConfig((cfg) => ({
                        ...cfg,
                        pyqExams: cfg.pyqExams.filter((_, idx) => idx !== index),
                      }))}
                      aria-label={`Remove ${exam.label}`}
                      style={{ padding: 8, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", cursor: builderConfig.pyqExams.length <= 1 ? "not-allowed" : "pointer", opacity: builderConfig.pyqExams.length <= 1 ? 0.4 : 1 }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" onClick={saveSettings} disabled={saving} style={buttonStyle}>{saving ? "Saving…" : "Save SOP settings"}</button>
            <button
              type="button"
              onClick={() => {
                setSettings({ ...DEFAULT_SOP_SETTINGS, builderConfig: DEFAULT_CARD_BUILDER_CONFIG });
                setError("");
                setSuccess("");
              }}
              disabled={saving}
              style={{ ...buttonStyle, background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border)" }}
            >
              Restore defaults
            </button>
          </div>
        </>
      )}
    </div>
  );
}
