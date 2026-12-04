import { useEffect, useState } from "react";
import { CARD_TYPE_OPTIONS, type CardType, type FlowchartCardData, type TableCardData } from "@flashcards/shared";
import { FlowchartDiagram } from "./FlowchartDiagram";

type CardPreviewProps = {
  cardType: CardType;
  front: string;
  back: string;
  clozeText: string;
  caseStem: string;
  imageUrl: string;
  flowchart: FlowchartCardData;
  table: TableCardData;
  onClose: () => void;
};

function maskClozeText(text: string, reveal: boolean, answer: string) {
  return text
    .replace(/\[([^\]]+)\]/g, (_match, hidden: string) => reveal ? hidden : "_______")
    .replace(/\{\{blank\}\}/g, reveal ? answer || "Answer" : "_______");
}

function maskFlowchartLabel(label: string, reveal: boolean) {
  return label.replace(/\[([^\]]+)\]/g, (_match, hidden: string) => reveal ? hidden : "_______");
}

export function CardPreview({
  cardType,
  front,
  back,
  clozeText,
  caseStem,
  imageUrl,
  flowchart,
  table,
  onClose,
}: CardPreviewProps) {
  const [showAnswer, setShowAnswer] = useState(false);
  const typeLabel = CARD_TYPE_OPTIONS.find((option) => option.value === cardType)?.label ?? "Card";

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div
      className="card-preview-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="card-preview-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="card-preview-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <header className="card-preview-dialog-header">
          <div>
            <span className="create-card-eyebrow">STUDY APP</span>
            <h2 id="card-preview-title">Card preview</h2>
          </div>
          <button type="button" className="card-preview-close" onClick={onClose} aria-label="Close preview">×</button>
        </header>

        <div className="card-preview-device">
          <div className="card-preview-status">
            <span>Memorix</span>
            <span>{showAnswer ? "ANSWER" : "QUESTION"}</span>
          </div>
          <article className="card-preview-card">
            <div className="card-preview-type">{typeLabel}</div>
            <div className="card-preview-content">
              {caseStem.trim() && (
                <section className="card-preview-case">
                  <span>CASE STEM</span>
                  <p>{caseStem}</p>
                </section>
              )}

              {cardType === "cloze" ? (
                <p className="card-preview-question">{maskClozeText(clozeText, showAnswer, back)}</p>
              ) : (
                front.trim() && <p className="card-preview-question">{front}</p>
              )}

              {cardType === "flowchart" && (
                <FlowchartDiagram
                  value={flowchart}
                  getNodeLabel={(node) => node.hideWholeNode && !showAnswer ? "________________" : maskFlowchartLabel(node.label, showAnswer)}
                />
              )}

              {cardType === "table" && (
                <div className="card-preview-table-scroll">
                  <table className="card-preview-table">
                    <tbody>
                      {[table.columns, ...table.rows].map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {table.columns.map((_, columnIndex) => {
                            const merge = table.merges?.find((item) =>
                              rowIndex >= item.rowIndex
                              && rowIndex < item.rowIndex + item.rowSpan
                              && columnIndex >= item.columnIndex
                              && columnIndex < item.columnIndex + item.columnSpan
                            );
                            if (merge && (merge.rowIndex !== rowIndex || merge.columnIndex !== columnIndex)) return null;
                            const Cell = rowIndex === 0 ? "th" : "td";
                            return <Cell key={columnIndex} rowSpan={merge?.rowSpan} colSpan={merge?.columnSpan}>{row[columnIndex] ?? ""}</Cell>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {cardType === "image" && (
                imageUrl
                  ? <img className="card-preview-image" src={imageUrl} alt="Card image preview" />
                  : <div className="card-preview-image-placeholder">Choose an image to preview it here.</div>
              )}
            </div>

            {showAnswer && cardType !== "cloze" && back.trim() && (
              <div className="card-preview-answer">
                <span>ANSWER</span>
                <p>{back}</p>
              </div>
            )}
          </article>
          <button type="button" className="card-preview-reveal" onClick={() => setShowAnswer((visible) => !visible)}>
            {showAnswer ? "Show question" : "Tap to see answer"}
          </button>
        </div>
        <p className="card-preview-footnote">Previewing the study-card view. Tags and references aren’t shown on the study card.</p>
      </section>
    </div>
  );
}
