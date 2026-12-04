import { useEffect, useState } from "react";
import { DEFAULT_SOP_SETTINGS, type SopSettings } from "@flashcards/shared";
import { api } from "../api";

type NumericSetting = "questionMaxChars" | "answerMaxChars" | "explanationMaxChars" | "questionMaxLineBreaks" | "endingPunctuationMinChars";
type BooleanSetting = "disallowHtml" | "checkRepeatedSpaces" | "checkPunctuationSpacing" | "requireCapitalizedStart" | "checkRepeatedWords" | "checkCommonTypos" | "requireEndingPunctuation";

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

export function SopManagementPage() {
  const [settings, setSettings] = useState<SopSettings>(DEFAULT_SOP_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    api.sopSettings()
      .then(setSettings)
      .catch((e: any) => setError(`Could not load SOP settings: ${e.message}`))
      .finally(() => setLoading(false));
  }, []);

  async function saveSettings() {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      setSettings(await api.updateSopSettings(settings));
      setSuccess("SOP settings saved. They now apply to card creation and edits.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg)",
    color: "var(--text)",
    fontSize: 14,
  };
  const buttonStyle: React.CSSProperties = {
    background: "var(--accent)",
    color: "#fff",
    border: 0,
    borderRadius: 8,
    padding: "11px 16px",
    fontWeight: 700,
    cursor: "pointer",
  };

  return (
    <div>
      <div className="page-header">
        <h1>Manage SOP</h1>
        <p>Configure card-writing rules enforced on dashboard and mobile card creation.</p>
      </div>

      {(error || success) && (
        <div style={{ marginBottom: 18, padding: "12px 14px", borderRadius: 8, border: `1px solid ${error ? "var(--red)" : "var(--green)"}`, background: error ? "rgba(239,68,68,.08)" : "rgba(16,185,129,.08)", color: error ? "var(--red)" : "var(--green)", fontSize: 14 }}>
          {error || success}
        </div>
      )}

      {loading ? (
        <section className="card">Loading SOP settings…</section>
      ) : (
        <>
          <section className="card" style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 17, marginBottom: 14 }}>Content limits</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "4px 16px" }}>
              {numericFields.map((field) => (
                <div className="form-group" key={field.key}>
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
                  <small style={{ color: "var(--text-tertiary)" }}>{field.description}</small>
                </div>
              ))}
            </div>
          </section>

          <section className="card" style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 17, marginBottom: 14 }}>Writing checks</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {booleanFields.map((field) => (
                <label key={field.key} style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={settings[field.key]}
                    onChange={(event) => setSettings((current) => ({ ...current, [field.key]: event.target.checked }))}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong style={{ display: "block", fontSize: 14 }}>{field.label}</strong>
                    <small style={{ color: "var(--text-tertiary)" }}>{field.description}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="card" style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 17, marginBottom: 8 }}>Required card structure</h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: 0 }}>
              Every card must have a question and answer. Cloze cards must contain exactly one answer in square brackets, such as <code>[oxygen]</code>. These structural requirements stay enforced so cards remain valid.
            </p>
          </section>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button onClick={saveSettings} disabled={saving} style={buttonStyle}>{saving ? "Saving…" : "Save SOP settings"}</button>
            <button onClick={() => { setSettings(DEFAULT_SOP_SETTINGS); setError(""); setSuccess(""); }} disabled={saving} style={{ ...buttonStyle, background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border)" }}>
              Restore defaults
            </button>
          </div>
        </>
      )}
    </div>
  );
}
