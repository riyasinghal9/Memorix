import { useState } from "react";
import { Check, Copy, GraduationCap, Pencil, Plus, Trash2 } from "lucide-react";
import { DEFAULT_MEDICAL_STREAMS, SS_SUBJECT_OPTIONS, type EducatorTrack } from "@flashcards/shared";
import { api } from "../api";
import { useEducatorWorkspace } from "../context/EducatorWorkspaceContext";

export function EducatorsPage() {
  const {
    educators,
    streams,
    activeTrackId,
    activeTrack,
    activeSsSubject,
    setActiveTrackId,
    setActiveSsSubject,
    refreshEducators,
  } = useEducatorWorkspace();

  const [name, setName] = useState("");
  const [brandName, setBrandName] = useState("");
  const [stream, setStream] = useState("PG");
  const [customStream, setCustomStream] = useState("");
  const [ssSubjects, setSsSubjects] = useState<string[]>([]);
  const [customSsSubject, setCustomSsSubject] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [cloneSourceByTarget, setCloneSourceByTarget] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const effectiveStream = stream === "__custom__" ? customStream.trim() : stream;

  function resetForm() {
    setEditingId(null);
    setName("");
    setBrandName("");
    setStream("PG");
    setCustomStream("");
    setSsSubjects([]);
    setCustomSsSubject("");
    setUserEmail("");
  }

  function startEdit(ed: EducatorTrack) {
    setEditingId(ed.id);
    setName(ed.name);
    setBrandName(ed.brandName ?? "");
    const isBuiltIn = DEFAULT_MEDICAL_STREAMS.some((s) => s.value === ed.stream) || streams.includes(ed.stream);
    if (isBuiltIn) {
      setStream(ed.stream);
      setCustomStream("");
    } else {
      setStream("__custom__");
      setCustomStream(ed.stream);
    }
    setSsSubjects(ed.ssSubjects ?? []);
    setUserEmail(ed.userEmail ?? "");
    setError("");
    setSuccess("");
  }

  function toggleSsSubject(sub: string) {
    setSsSubjects((cur) => (cur.includes(sub) ? cur.filter((s) => s !== sub) : [...cur, sub]));
  }

  function addCustomSsSubject() {
    const clean = customSsSubject.trim();
    if (!clean) return;
    if (!ssSubjects.includes(clean)) setSsSubjects((cur) => [...cur, clean]);
    setCustomSsSubject("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Educator / Brand name is required.");
    if (!effectiveStream) return setError("Stream is required.");
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        name: name.trim(),
        brandName: brandName.trim() || null,
        stream: effectiveStream,
        ssSubjects: effectiveStream === "SS" ? ssSubjects : [],
        userEmail: userEmail.trim() || null,
      };
      if (editingId) {
        await api.updateEducator(editingId, payload);
        setSuccess(`Updated educator "${payload.name}".`);
      } else {
        const created = await api.createEducator(payload);
        setActiveTrackId(created.id);
        setSuccess(`Added educator "${payload.name}" (${payload.stream}) and switched workspace to it.`);
      }
      resetForm();
      await refreshEducators();
    } catch (err: any) {
      setError(err?.message || "Failed to save educator.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCloneTaxonomy(targetId: string) {
    const sourceId = cloneSourceByTarget[targetId];
    if (!sourceId) return setError("Select a source educator to clone taxonomy from.");
    setCloningId(targetId);
    setError("");
    setSuccess("");
    try {
      const res = await api.cloneTaxonomy(sourceId, targetId);
      setSuccess(`Cloned ${res.subjectsCreated} subjects, ${res.topicsCreated} topics, and ${res.subtopicsCreated} subtopics.`);
      await refreshEducators();
    } catch (err: any) {
      setError(err?.message || "Failed to clone taxonomy.");
    } finally {
      setCloningId(null);
    }
  }

  async function handleDelete(ed: EducatorTrack) {
    if (ed.isDefault) return;
    setError("");
    setSuccess("");
    try {
      await api.deleteEducator(ed.id);
      setSuccess(`Archived educator "${ed.name}".`);
      await refreshEducators();
    } catch (err: any) {
      setError(err?.message || "Failed to remove educator.");
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Educators &amp; Streams</h1>
          <p className="subtitle">
            Manage medical streams (UG, PG, SS) and educator tracks. Switch the active educator in the top-right bar to scope all Content Ops pages.
          </p>
        </div>
      </div>

      {error && <div className="error-banner" style={{ marginBottom: 14 }}>{error}</div>}
      {success && (
        <div
          style={{
            marginBottom: 14,
            padding: "10px 14px",
            borderRadius: 8,
            background: "rgba(22,163,74,0.12)",
            border: "1px solid rgba(22,163,74,0.3)",
            color: "var(--green, #16a34a)",
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {success}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(300px, 380px) 1fr", gap: 20, alignItems: "start" }}>
        <section className="card">
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>
            {editingId ? "Edit Educator Track" : "Add Educator Track"}
          </h2>
          <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-group">
              <label htmlFor="ed-name">Educator / Brand Name *</label>
              <input
                id="ed-name"
                className="create-card-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dr. Sharma or Marrow Biochem"
              />
            </div>

            <div className="form-group">
              <label htmlFor="ed-brand">Subtitle / Cohort Label (optional)</label>
              <input
                id="ed-brand"
                className="create-card-input"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g. Rapid Revision 2026"
              />
            </div>

            <div className="form-group">
              <label htmlFor="ed-stream">Medical Stream *</label>
              <select
                id="ed-stream"
                className="create-card-input"
                value={stream}
                onChange={(e) => setStream(e.target.value)}
              >
                {streams.map((s) => {
                  const meta = DEFAULT_MEDICAL_STREAMS.find((m) => m.value === s);
                  return (
                    <option key={s} value={s}>
                      {meta ? meta.label : s}
                    </option>
                  );
                })}
                <option value="__custom__">+ Custom stream…</option>
              </select>
            </div>

            {stream === "__custom__" && (
              <div className="form-group">
                <label htmlFor="ed-custom-stream">Custom Stream Name *</label>
                <input
                  id="ed-custom-stream"
                  className="create-card-input"
                  value={customStream}
                  onChange={(e) => setCustomStream(e.target.value)}
                  placeholder="e.g. FMGE, USMLE, Nursing"
                />
              </div>
            )}

            {effectiveStream === "SS" && (
              <div className="form-group">
                <label>SS Specialty Subjects</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                  {SS_SUBJECT_OPTIONS.map((sub) => {
                    const selected = ssSubjects.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleSsSubject(sub)}
                        style={{
                          padding: "4px 9px",
                          borderRadius: 999,
                          border: `1px solid ${selected ? "var(--accent)" : "var(--border)"}`,
                          background: selected ? "rgba(13,148,136,0.12)" : "var(--surface)",
                          color: selected ? "var(--accent)" : "var(--text-secondary)",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {selected ? "✓ " : ""}{sub}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="create-card-input"
                    value={customSsSubject}
                    onChange={(e) => setCustomSsSubject(e.target.value)}
                    placeholder="Add custom SS subject..."
                  />
                  <button type="button" className="btn-secondary" onClick={addCustomSsSubject}>Add</button>
                </div>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="ed-email">Linked Educator Login Email (optional)</label>
              <input
                id="ed-email"
                type="email"
                className="create-card-input"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                placeholder="educator@example.com (for final approval login)"
              />
              <small style={{ color: "var(--text-tertiary)" }}>
                Leave blank to build decks first and link an educator login later.
              </small>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button type="submit" className="btn-primary" disabled={saving} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Plus size={14} />
                <span>{saving ? "Saving…" : editingId ? "Save Changes" : "Add Educator"}</span>
              </button>
              {editingId && (
                <button type="button" className="btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, margin: 0 }}>Educator Tracks ({educators.length})</h2>
            {activeTrack?.stream === "SS" && (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>Active SS Subject:</span>
                <select
                  aria-label="Active SS subject"
                  value={activeSsSubject}
                  onChange={(e) => setActiveSsSubject(e.target.value)}
                  style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 12.5 }}
                >
                  <option value="">All SS Subjects</option>
                  {(activeTrack.ssSubjects?.length ? activeTrack.ssSubjects : [...SS_SUBJECT_OPTIONS]).map((sub) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {educators.map((ed) => {
              const isActive = ed.id === activeTrackId;
              const otherTracks = educators.filter((other) => other.id !== ed.id);
              return (
                <div
                  key={ed.id}
                  data-testid={`educator-card-${ed.id}`}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    border: `1.5px solid ${isActive ? "var(--accent)" : "var(--border)"}`,
                    background: isActive ? "rgba(13,148,136,0.05)" : "var(--surface)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <GraduationCap size={16} color={isActive ? "var(--accent)" : "var(--text-secondary)"} />
                        <strong style={{ fontSize: 15 }}>{ed.name}</strong>
                        <span className="badge" style={{ fontSize: 11, fontWeight: 700 }}>{ed.stream}</span>
                        {ed.isDefault && <span className="badge" style={{ fontSize: 11 }}>Default</span>}
                        {isActive && (
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--accent)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <Check size={12} /> Active Workspace
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
                        {ed.brandName ? `${ed.brandName} · ` : ""}
                        {ed.deckCount ?? 0} decks · {ed.subjectCount ?? 0} taxonomy subjects
                        {ed.userEmail ? ` · Login: ${ed.userEmail}` : " · No login linked yet"}
                      </div>
                      {ed.stream === "SS" && ed.ssSubjects.length > 0 && (
                        <div style={{ fontSize: 12, color: "var(--text-tertiary)", marginTop: 4 }}>
                          SS Subjects: {ed.ssSubjects.join(", ")}
                        </div>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {!isActive && (
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: "5px 10px", fontSize: 12 }}
                          onClick={() => setActiveTrackId(ed.id)}
                        >
                          Switch to Workspace
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: "5px 9px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
                        onClick={() => startEdit(ed)}
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      {!ed.isDefault && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "5px 9px", fontSize: 12, color: "var(--red, #dc2626)" }}
                          onClick={() => void handleDelete(ed)}
                          title="Archive educator"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {otherTracks.length > 0 && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Copy size={13} color="var(--text-tertiary)" />
                      <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Clone taxonomy from:</span>
                      <select
                        value={cloneSourceByTarget[ed.id] ?? ""}
                        onChange={(e) => setCloneSourceByTarget((cur) => ({ ...cur, [ed.id]: e.target.value }))}
                        style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 12 }}
                      >
                        <option value="">Select source educator…</option>
                        {otherTracks.map((src) => (
                          <option key={src.id} value={src.id}>
                            {src.name} ({src.stream})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={!cloneSourceByTarget[ed.id] || cloningId === ed.id}
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() => void handleCloneTaxonomy(ed.id)}
                      >
                        {cloningId === ed.id ? "Cloning…" : "Clone Taxonomy"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
