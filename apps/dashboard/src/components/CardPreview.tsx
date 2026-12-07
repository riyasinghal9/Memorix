import { useEffect, useState } from "react";
import { Smartphone, Tablet } from "lucide-react";
import { CARD_TYPE_OPTIONS, DEFAULT_CARD_VISUAL_STYLE, getCardFontFamilyCss, type CardType, type CardVisualStyleConfig, type FlowchartCardData, type ImageOcclusionBox, type ImageRevealMode, type TableCardData } from "@flashcards/shared";
import { FlowchartDiagram } from "./FlowchartDiagram";

type CardPreviewProps = {
  cardType: CardType;
  front: string;
  back: string;
  clozeText: string;
  caseStem: string;
  imageUrl: string;
  imageOcclusions?: ImageOcclusionBox[];
  defaultImageRevealMode?: ImageRevealMode;
  flowchart: FlowchartCardData;
  table: TableCardData;
  visualStyle?: CardVisualStyleConfig;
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
  imageOcclusions = [],
  defaultImageRevealMode = "single",
  flowchart,
  table,
  visualStyle = DEFAULT_CARD_VISUAL_STYLE,
  onClose,
}: CardPreviewProps) {
  const [showAnswer, setShowAnswer] = useState(false);
  const [revealedMaskIds, setRevealedMaskIds] = useState<string[]>([]);
  const [deviceMode, setDeviceMode] = useState<"phone" | "tablet">("phone");
  const typeLabel = CARD_TYPE_OPTIONS.find((option) => option.value === cardType)?.label ?? "Card";
  const previewVisualVars = {
    "--card-font-family": getCardFontFamilyCss(visualStyle.fontFamily),
    "--card-q-size": `${visualStyle.questionFontSize}px`,
    "--card-a-size": `${visualStyle.answerFontSize}px`,
    "--card-exp-size": `${visualStyle.explanationFontSize}px`,
    "--card-media-size": `${visualStyle.richMediaFontSize}px`,
    "--card-line-height": String(visualStyle.lineHeight),
    "--card-media-frame-height": `${visualStyle.richMediaFrameHeight}px`,
  } as React.CSSProperties;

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
        className={`card-preview-dialog is-${deviceMode}`}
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
          <div className="card-preview-header-actions">
            <div className="card-preview-device-toggle" role="group" aria-label="Preview device size">
              <button
                type="button"
                aria-pressed={deviceMode === "phone"}
                className={`card-preview-device-btn${deviceMode === "phone" ? " is-active" : ""}`}
                onClick={() => setDeviceMode("phone")}
                data-testid="preview-device-phone"
              >
                <Smartphone size={14} aria-hidden="true" />
                <span>Phone</span>
              </button>
              <button
                type="button"
                aria-pressed={deviceMode === "tablet"}
                className={`card-preview-device-btn${deviceMode === "tablet" ? " is-active" : ""}`}
                onClick={() => setDeviceMode("tablet")}
                data-testid="preview-device-tablet"
              >
                <Tablet size={14} aria-hidden="true" />
                <span>Tablet</span>
              </button>
            </div>
            <button type="button" className="card-preview-close" onClick={onClose} aria-label="Close preview">×</button>
          </div>
        </header>

        <div className={`card-preview-device is-${deviceMode}`} style={previewVisualVars} data-testid="card-preview-device">
          <div className="card-preview-status">
            <span>Memorix · {deviceMode === "phone" ? "375px" : "768px"}</span>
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
                <div className="unified-media-frame is-preview" data-testid="preview-unified-media-frame">
                  <FlowchartDiagram
                    value={flowchart}
                    getNodeLabel={(node) => node.hideWholeNode && !showAnswer ? "________________" : maskFlowchartLabel(node.label, showAnswer)}
                  />
                </div>
              )}

              {cardType === "table" && (
                <div className="unified-media-frame is-preview" data-testid="preview-unified-media-frame">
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
                </div>
              )}

              {cardType === "image" && (
                <>
                  <div className="unified-media-frame is-preview" data-testid="preview-unified-media-frame">
                    {imageUrl
                      ? (
                        <div className="card-preview-image-wrap">
                          <img className="card-preview-image" src={imageUrl} alt="Card image preview" />
                          {imageOcclusions.map((box, index) => {
                            const isRevealed = showAnswer || revealedMaskIds.includes(box.id);
                            return (
                              <button
                                key={box.id}
                                type="button"
                                data-testid={`preview-occlusion-${index}`}
                                aria-pressed={isRevealed}
                                aria-label={isRevealed ? `Hide mask ${index + 1}` : `Reveal mask ${index + 1}`}
                                className={`card-preview-occlusion${isRevealed ? " is-revealed" : ""}`}
                                style={{
                                  left: `${box.x}%`,
                                  top: `${box.y}%`,
                                  width: `${box.width}%`,
                                  height: `${box.height}%`,
                                }}
                                onClick={() => {
                                  if (showAnswer) return;
                                  if (defaultImageRevealMode === "all") {
                                    setShowAnswer(true);
                                    return;
                                  }
                                  setRevealedMaskIds((prev) =>
                                    prev.includes(box.id) ? prev.filter((id) => id !== box.id) : [...prev, box.id]
                                  );
                                }}
                              >
                                {!isRevealed && box.label?.trim() ? box.label.trim() : null}
                              </button>
                            );
                          })}
                        </div>
                      )
                      : <div className="card-preview-image-placeholder">Choose an image to preview it here.</div>}
                  </div>
                  {imageUrl && imageOcclusions.length > 0 && !showAnswer && (
                    <p className="card-preview-mask-hint" data-testid="card-preview-mask-hint">
                      Tap any mask to reveal single answer
                    </p>
                  )}
                </>
              )}
            </div>

            {showAnswer && cardType !== "cloze" && back.trim() && (
              <div className="card-preview-answer">
                <span>ANSWER</span>
                <p>{back}</p>
              </div>
            )}
          </article>
          <button
            type="button"
            className="card-preview-reveal"
            onClick={() => {
              setShowAnswer((visible) => {
                if (visible) setRevealedMaskIds([]);
                return !visible;
              });
            }}
          >
            {showAnswer ? "Show question" : "Tap to see answer"}
          </button>
        </div>
        <p className="card-preview-footnote">Previewing the study-card view. Tags and references aren’t shown on the study card.</p>
      </section>
    </div>
  );
}
