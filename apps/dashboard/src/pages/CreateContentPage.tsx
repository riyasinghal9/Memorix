import { useEffect, useState } from "react";
import { api } from "../api";

const COMMON_TYPO_REPLACEMENTS: Record<string, string> = {
  teh: "the", recieve: "receive", recieved: "received", seperate: "separate", occured: "occurred",
  occurence: "occurrence", definately: "definitely", accomodate: "accommodate", adress: "address",
  grammer: "grammar", untill: "until", wich: "which", becuase: "because", begining: "beginning",
  commited: "committed", enviroment: "environment", goverment: "government", independant: "independent",
  neccessary: "necessary", possble: "possible", recomend: "recommend", succesful: "successful",
  transfered: "transferred", writting: "writing", alot: "a lot",
};

function checkWritingQuality(text: string): string[] {
  const warnings: string[] = [];
  const clean = text.trim();
  if (!clean) return warnings;
  if (/\s{2,}/.test(clean)) warnings.push("Remove repeated spaces.");
  if (/\s[,.!?;]/.test(clean)) warnings.push("Remove space before punctuation.");
  if (!/[.!?]$/.test(clean) && clean.length > 80) warnings.push("Consider ending the text with punctuation.");
  if (/^[a-z]/.test(clean)) warnings.push("Start the sentence with a capital letter.");

  const typoMatches = clean.toLowerCase().match(/[a-z]+/g) ?? [];
  for (const word of typoMatches) {
    if (COMMON_TYPO_REPLACEMENTS[word]) {
      warnings.push(`Possible spelling mistake: “${word}” → “${COMMON_TYPO_REPLACEMENTS[word]}”.`);
    }
  }
  return [...new Set(warnings)].slice(0, 8);
}

export function CreateContentPage() {
  const [creators, setCreators] = useState<any[]>([]);
  const [taxonomy, setTaxonomy] = useState<any[]>([]);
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
  const [cardType, setCardType] = useState("basic");
  const [category, setCategory] = useState("factual");
  const [difficulty, setDifficulty] = useState("2");
  const [clozeText, setClozeText] = useState("");
  const [createdCards, setCreatedCards] = useState<any[]>([]);
  const [savingDeck, setSavingDeck] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    Promise.all([api.creators(), api.getTaxonomy()])
      .then(([c, t]) => { setCreators(c); setTaxonomy(t); })
      .catch(() => {});
  }, []);

  const subject = taxonomy.find((item) => item.id === subjectId);
  const topic = subject?.topics?.find((item: any) => item.id === topicId);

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
      setDeckId(deck.id);
      setSuccess(`Deck created: ${deck.title}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingDeck(false);
    }
  }

  const activeText = cardType === "cloze" ? clozeText : front;
  const writingWarnings = [...checkWritingQuality(activeText), ...checkWritingQuality(back), ...checkWritingQuality(explanation)];

  async function createCard() {
    if (!deckId) return setError("Create or select a deck before adding cards.");
    if (!back.trim() || (cardType === "basic" && !front.trim()) || (cardType === "cloze" && !clozeText.includes("{{blank}}"))) {
      return setError(cardType === "cloze" ? "Cloze text must include {{blank}} and the answer is required." : "Question and answer are required.");
    }
    if (writingWarnings.length > 0) {
      return setError(`Fix the following issues before submitting: ${writingWarnings.join(" ")}`);
    }
    setSavingCard(true);
    setError("");
    setSuccess("");
    try {
      const card = await api.createContentCard(deckId, {
        front: cardType === "basic" ? front.trim() : clozeText.trim(),
        back: back.trim(),
        explanation: explanation.trim() || undefined,
        personalNote: personalNote.trim() || undefined,
        difficulty: Number(difficulty),
        cardType: cardType as "basic" | "cloze",
        category: category as "factual" | "conceptual",
        clozeText: cardType === "cloze" ? clozeText.trim() : undefined,
        subjectId: subjectId || undefined,
        topicId: topicId || undefined,
        subtopicId: subtopicId || undefined,
      });
      setCreatedCards((items) => [card, ...items]);
      setFront(""); setBack(""); setExplanation(""); setPersonalNote(""); setClozeText("");
      setSuccess("Card added to the deck.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingCard(false);
    }
  }

  const inputStyle: React.CSSProperties = { width: "100%", padding: "11px 13px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 14 };

  return (
    <div>
      <div className="page-header">
        <h1>Create Content</h1>
        <p>Create a deck and add draft cards for governance review</p>
      </div>

      {(error || success) && (
        <div style={{ marginBottom: 18, padding: "12px 14px", borderRadius: 8, border: `1px solid ${error ? "var(--red)" : "var(--green)"}`, background: error ? "rgba(239,68,68,.08)" : "rgba(16,185,129,.08)", color: error ? "var(--red)" : "var(--green)", fontSize: 14 }}>
          {error || success}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: deckId ? "1fr" : "minmax(280px, 0.85fr) minmax(420px, 1.15fr)", gap: 20, alignItems: "start" }}>
        <section className="card" style={deckId ? { padding: 16 } : undefined}>
          {deckId ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 12, color: "var(--text-tertiary)", textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 700 }}>Deck ready</div>
                <h2 style={{ fontSize: 18, marginTop: 2 }}>{deckTitle}</h2>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13, color: "var(--text-secondary)" }}>
                {subjectId && <span>Subject: <b>{subject?.name}</b></span>}
                {targetCardCount && <span>Target: <b>{targetCardCount}</b> cards</span>}
                {deadline && <span>Deadline: <b>{new Date(deadline).toLocaleDateString("en-IN")}</b></span>}
              </div>
              <span style={{ padding: "6px 10px", borderRadius: 999, background: "var(--green-subtle)", color: "var(--green)", fontSize: 12, fontWeight: 700 }}>DRAFT · {deckId}</span>
            </div>
          ) : (
            <>
          <h2 style={{ fontSize: 18, marginBottom: 16 }}>1. Deck essentials</h2>
          <div className="form-group"><label>Deck title *</label><input value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} placeholder="e.g. Cardiology Basics" disabled={!!deckId} style={inputStyle} /></div>
          <div className="form-group"><label>Description</label><textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What should learners understand?" disabled={!!deckId} style={{ ...inputStyle, minHeight: 82, resize: "vertical" }} /></div>
          <div className="form-group"><label>Assign creator</label><select value={creatorId} onChange={(e) => setCreatorId(e.target.value)} disabled={!!deckId} style={inputStyle}><option value="">Unassigned</option>{creators.map((c) => <option key={c.id} value={c.id}>{c.displayName || c.email}</option>)}</select></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group"><label>Target cards</label><input type="number" min="1" value={targetCardCount} onChange={(e) => setTargetCardCount(e.target.value)} disabled={!!deckId} style={inputStyle} placeholder="50" /></div>
            <div className="form-group"><label>Deadline</label><input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} disabled={!!deckId} style={inputStyle} /></div>
          </div>
          <div className="form-group"><label>Subject</label><select value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); setSubtopicId(""); }} disabled={!!deckId} style={inputStyle}><option value="">Select subject</option>{taxonomy.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group"><label>Topic</label><select value={topicId} onChange={(e) => { setTopicId(e.target.value); setSubtopicId(""); }} disabled={!!deckId || !subjectId} style={inputStyle}><option value="">Select topic</option>{subject?.topics?.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
            <div className="form-group"><label>Subtopic</label><select value={subtopicId} onChange={(e) => setSubtopicId(e.target.value)} disabled={!!deckId || !topicId} style={inputStyle}><option value="">Select subtopic</option>{topic?.subtopics?.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          </div>
          {!deckId ? (
            <button onClick={createDeck} disabled={!deckTitle.trim() || savingDeck} style={{ width: "100%", background: "var(--accent)", color: "#fff", border: 0, borderRadius: 8, padding: "12px", fontWeight: 700, cursor: "pointer" }}>{savingDeck ? "Creating..." : "Create Deck"}</button>
          ) : (
            <div style={{ padding: "12px", borderRadius: 8, background: "var(--green-subtle)", color: "var(--green)", fontWeight: 700 }}>Deck ready — ID: {deckId}</div>
          )}
        </>
          )}
        </section>

        <section className="card">
          <h2 style={{ fontSize: 18, marginBottom: 16 }}>2. Create cards</h2>
          {!deckId && <div style={{ marginBottom: 14, padding: "10px 12px", borderRadius: 8, background: "rgba(245,158,11,.1)", color: "var(--yellow)", fontSize: 13 }}>Create the deck first to enable card creation.</div>}
          {writingWarnings.length > 0 && (
            <div style={{ marginBottom: 14, padding: "10px 12px", borderRadius: 8, border: "1px solid rgba(245,158,11,.35)", background: "rgba(245,158,11,.08)", color: "var(--yellow)", fontSize: 12 }}>
              <b>Writing check</b>
              <ul style={{ margin: "6px 0 0 18px" }}>{[...new Set(writingWarnings)].map((warning) => <li key={warning}>{warning}</li>)}</ul>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <div className="form-group"><label>Card type</label><select value={cardType} onChange={(e) => setCardType(e.target.value)} disabled={!deckId} style={inputStyle}><option value="basic">Basic</option><option value="cloze">Cloze</option></select></div>
            <div className="form-group"><label>Category</label><select value={category} onChange={(e) => setCategory(e.target.value)} disabled={!deckId} style={inputStyle}><option value="factual">Factual</option><option value="conceptual">Conceptual</option></select></div>
            <div className="form-group"><label>Difficulty</label><select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={!deckId} style={inputStyle}>{[0,1,2,3,4].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
          </div>

          {cardType === "basic" ? (
            <div className="form-group"><label>Question *</label><textarea value={front} onChange={(e) => setFront(e.target.value)} disabled={!deckId} style={{ ...inputStyle, minHeight: 90, resize: "vertical" }} placeholder="Ask one clear, single-concept question" /></div>
          ) : (
            <div className="form-group"><label>Cloze text * <span style={{ color: "var(--text-tertiary)" }}>(use {"{{blank}}"})</span></label><textarea value={clozeText} onChange={(e) => setClozeText(e.target.value)} disabled={!deckId} style={{ ...inputStyle, minHeight: 90, resize: "vertical" }} placeholder="The mitral valve separates the left atrium from the {{blank}}." /></div>
          )}
          <div className="form-group"><label>Answer *</label><textarea value={back} onChange={(e) => setBack(e.target.value)} disabled={!deckId} style={{ ...inputStyle, minHeight: 90, resize: "vertical" }} placeholder="Provide a complete but concise answer" /></div>
          <div className="form-group"><label>Explanation</label><textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} disabled={!deckId} style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} placeholder="Optional reasoning or context" /></div>
          <div className="form-group"><label>Creator note</label><textarea value={personalNote} onChange={(e) => setPersonalNote(e.target.value)} disabled={!deckId} style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} placeholder="Internal note for reviewers" /></div>
          <button onClick={createCard} disabled={!deckId || savingCard} style={{ width: "100%", background: deckId ? "var(--accent)" : "var(--text-tertiary)", color: "#fff", border: 0, borderRadius: 8, padding: "12px", fontWeight: 700, cursor: deckId ? "pointer" : "not-allowed" }}>{savingCard ? "Adding..." : "+ Add Card"}</button>

          {createdCards.length > 0 && (
            <div style={{ marginTop: 20 }}><h3 style={{ fontSize: 14, marginBottom: 10 }}>Cards added this session ({createdCards.length})</h3><div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{createdCards.map((card, index) => <div key={card.id || index} style={{ padding: 10, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg-card-hover)", fontSize: 13 }}><b>{card.front}</b><div style={{ color: "var(--text-secondary)", marginTop: 4 }}>{card.back}</div></div>)}</div></div>
          )}
        </section>
      </div>
    </div>
  );
}
