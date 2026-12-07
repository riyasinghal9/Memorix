import { useEffect, useState } from "react";
import { api } from "../api";
import { useEducatorWorkspace } from "../context/EducatorWorkspaceContext";

type Subtopic = { id: string; name: string; topicId: string };
type Topic = { id: string; name: string; subjectId: string; subtopics: Subtopic[] };
type Subject = { id: string; name: string; topics: Topic[] };

export function TaxonomyPage() {
  const { educators, activeTrackId, activeTrack } = useEducatorWorkspace();
  const [taxonomy, setTaxonomy] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [newSubject, setNewSubject] = useState("");
  const [newTopics, setNewTopics] = useState<Record<string, string>>({});
  const [newSubtopics, setNewSubtopics] = useState<Record<string, string>>({});
  const [cloneSourceId, setCloneSourceId] = useState("");
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await api.getTaxonomy(activeTrackId || undefined);
      setTaxonomy(data);
    } catch { setTaxonomy([]); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [activeTrackId]);

  async function addSubject() {
    if (!newSubject.trim()) return;
    setError("");
    try {
      await api.createSubject(newSubject.trim(), activeTrackId || undefined);
      setNewSubject("");
      await load();
    } catch (e: any) { setError(e.message); }
  }

  async function handleCloneTaxonomy() {
    if (!cloneSourceId || !activeTrackId) return;
    setCloning(true);
    setError("");
    try {
      await api.cloneTaxonomy(cloneSourceId, activeTrackId);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setCloning(false); }
  }

  async function addTopic(subjectId: string) {
    const name = newTopics[subjectId]?.trim();
    if (!name) return;
    setError("");
    try {
      await api.createTopic(name, subjectId);
      setNewTopics((p) => ({ ...p, [subjectId]: "" }));
      await load();
    } catch (e: any) { setError(e.message); }
  }

  async function addSubtopic(topicId: string) {
    const name = newSubtopics[topicId]?.trim();
    if (!name) return;
    setError("");
    try {
      await api.createSubtopic(name, topicId);
      setNewSubtopics((p) => ({ ...p, [topicId]: "" }));
      await load();
    } catch (e: any) { setError(e.message); }
  }

  async function removeSubject(id: string) {
    setError("");
    try { await api.deleteSubject(id); await load(); }
    catch (e: any) { setError(e.message); }
  }

  async function removeTopic(id: string) {
    setError("");
    try { await api.deleteTopic(id); await load(); }
    catch (e: any) { setError(e.message); }
  }

  async function removeSubtopic(id: string) {
    setError("");
    try { await api.deleteSubtopic(id); await load(); }
    catch (e: any) { setError(e.message); }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Taxonomy Management</h1>
        <p>Subject → Topic → Subtopic hierarchy (predefined, no free-text tagging)</p>
      </div>

      {error && (
        <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid var(--red)", borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: "var(--red)", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Add subject + Clone from another educator */}
      <div className="card" style={{ marginBottom: 20, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>
            Add Subject {activeTrack ? `for ${activeTrack.name} (${activeTrack.stream})` : ""}
          </div>
          {educators.filter((e) => e.id !== activeTrackId).length > 0 && activeTrackId && (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <select
                value={cloneSourceId}
                onChange={(e) => setCloneSourceId(e.target.value)}
                style={{ ...inputStyle, width: "auto", fontSize: 12.5, padding: "5px 8px" }}
              >
                <option value="">Clone taxonomy from…</option>
                {educators.filter((e) => e.id !== activeTrackId).map((ed) => (
                  <option key={ed.id} value={ed.id}>{ed.name} ({ed.stream})</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCloneTaxonomy}
                disabled={!cloneSourceId || cloning}
                style={{ ...btnPrimary, padding: "6px 12px", fontSize: 12.5 }}
              >
                {cloning ? "Cloning…" : "Clone"}
              </button>
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            placeholder="e.g. Anatomy, Pharmacology"
            onKeyDown={(e) => e.key === "Enter" && addSubject()}
            style={inputStyle}
          />
          <button onClick={addSubject} disabled={!newSubject.trim()} style={btnPrimary}>Add</button>
        </div>
      </div>

      {loading ? (
        <div className="loading">Loading taxonomy...</div>
      ) : taxonomy.length === 0 ? (
        <div className="empty-state">
          <h3>No subjects yet</h3>
          <p>Add a subject to get started</p>
        </div>
      ) : (
        taxonomy.map((subject) => (
          <div key={subject.id} className="card" style={{ marginBottom: 16, padding: 0 }}>
            {/* Subject header */}
            <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{subject.name}</div>
              <button onClick={() => removeSubject(subject.id)} style={btnSmallRed} title="Delete subject">×</button>
            </div>

            {/* Topics */}
            <div style={{ padding: "12px 20px" }}>
              {subject.topics.map((topic) => (
                <div key={topic.id} style={{ marginBottom: 14, paddingLeft: 16, borderLeft: "2px solid var(--accent)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{topic.name}</div>
                    <button onClick={() => removeTopic(topic.id)} style={{ ...btnSmallRed, padding: "2px 8px", fontSize: 11 }}>×</button>
                  </div>

                  {/* Subtopics */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                    {topic.subtopics.map((sub) => (
                      <span key={sub.id} style={{ fontSize: 12, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 12, padding: "3px 10px", display: "flex", alignItems: "center", gap: 4 }}>
                        {sub.name}
                        <button onClick={() => removeSubtopic(sub.id)} style={{ background: "none", border: "none", color: "var(--red)", cursor: "pointer", fontSize: 11, padding: 0 }}>×</button>
                      </span>
                    ))}
                  </div>

                  {/* Add subtopic */}
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      value={newSubtopics[topic.id] ?? ""}
                      onChange={(e) => setNewSubtopics((p) => ({ ...p, [topic.id]: e.target.value }))}
                      placeholder="Add subtopic..."
                      onKeyDown={(e) => e.key === "Enter" && addSubtopic(topic.id)}
                      style={{ ...inputStyle, fontSize: 12, padding: "4px 8px" }}
                    />
                    <button
                      onClick={() => addSubtopic(topic.id)}
                      disabled={!newSubtopics[topic.id]?.trim()}
                      style={{ ...btnPrimary, fontSize: 11, padding: "4px 10px" }}
                    >+</button>
                  </div>
                </div>
              ))}

              {/* Add topic */}
              <div style={{ display: "flex", gap: 6, marginTop: 8, paddingLeft: 16 }}>
                <input
                  value={newTopics[subject.id] ?? ""}
                  onChange={(e) => setNewTopics((p) => ({ ...p, [subject.id]: e.target.value }))}
                  placeholder="Add topic..."
                  onKeyDown={(e) => e.key === "Enter" && addTopic(subject.id)}
                  style={{ ...inputStyle, fontSize: 12, padding: "6px 10px" }}
                />
                <button
                  onClick={() => addTopic(subject.id)}
                  disabled={!newTopics[subject.id]?.trim()}
                  style={{ ...btnPrimary, fontSize: 12, padding: "6px 12px" }}
                >+ Topic</button>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  flex: 1, padding: "8px 12px", background: "var(--bg)", border: "1px solid var(--border)",
  borderRadius: 8, color: "var(--text)", fontSize: 13,
};

const btnPrimary: React.CSSProperties = {
  background: "var(--accent)", color: "#fff", border: "none", borderRadius: 8,
  padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer",
};

const btnSmallRed: React.CSSProperties = {
  background: "rgba(239,68,68,0.15)", color: "var(--red)",
  border: "none", borderRadius: 6, padding: "5px 10px", fontSize: 13, cursor: "pointer",
};
