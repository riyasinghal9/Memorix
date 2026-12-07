import { useEffect, useRef, useState } from "react";
import { Maximize2, Type, X } from "lucide-react";
import type { ImageOcclusionBox } from "@flashcards/shared";

interface ImageOcclusionEditorProps {
  imageUrl: string;
  occlusions: ImageOcclusionBox[];
  onChange: (next: ImageOcclusionBox[]) => void;
  disabled?: boolean;
}

type InteractionState =
  | { mode: "draw"; startX: number; startY: number; currentX: number; currentY: number }
  | { mode: "move"; boxId: string; startX: number; startY: number; origX: number; origY: number; width: number; height: number }
  | { mode: "resize"; boxId: string; startX: number; startY: number; origX: number; origY: number; origW: number; origH: number };

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, Number(value.toFixed(2))));
}

function normalizeDrawRect(startX: number, startY: number, currentX: number, currentY: number) {
  const x = Math.min(startX, currentX);
  const y = Math.min(startY, currentY);
  const width = Math.abs(currentX - startX);
  const height = Math.abs(currentY - startY);
  return { x, y, width, height };
}

type OcclusionStageProps = {
  imageUrl: string;
  occlusions: ImageOcclusionBox[];
  onChange: (next: ImageOcclusionBox[]) => void;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  editingTextId: string | null;
  onEditTextId: (id: string | null) => void;
  disabled: boolean;
  enlarged?: boolean;
};

function OcclusionStage({
  imageUrl,
  occlusions,
  onChange,
  selectedId,
  onSelectId,
  editingTextId,
  onEditTextId,
  disabled,
  enlarged = false,
}: OcclusionStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [interaction, setInteraction] = useState<InteractionState | null>(null);

  function getRelativePercent(clientX: number, clientY: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: clampPercent(((clientX - rect.left) / rect.width) * 100),
      y: clampPercent(((clientY - rect.top) / rect.height) * 100),
    };
  }

  function handleStagePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    if ((event.target as HTMLElement).closest("[data-occlusion-control]")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = getRelativePercent(event.clientX, event.clientY);
    onSelectId(null);
    onEditTextId(null);
    setInteraction({
      mode: "draw",
      startX: point.x,
      startY: point.y,
      currentX: point.x,
      currentY: point.y,
    });
  }

  function handleBoxPointerDown(event: React.PointerEvent<HTMLDivElement>, box: ImageOcclusionBox) {
    if (disabled) return;
    if (
      (event.target as HTMLElement).closest("[data-occlusion-delete]")
      || (event.target as HTMLElement).closest("[data-occlusion-text-btn]")
      || (event.target as HTMLElement).closest("[data-occlusion-popover]")
      || (event.target as HTMLElement).closest("[data-occlusion-resize]")
    ) {
      return;
    }
    event.stopPropagation();
    onSelectId(box.id);
    if (editingTextId && editingTextId !== box.id) onEditTextId(null);
    stageRef.current?.setPointerCapture(event.pointerId);
    const point = getRelativePercent(event.clientX, event.clientY);
    setInteraction({
      mode: "move",
      boxId: box.id,
      startX: point.x,
      startY: point.y,
      origX: box.x,
      origY: box.y,
      width: box.width,
      height: box.height,
    });
  }

  function handleResizePointerDown(event: React.PointerEvent<HTMLSpanElement>, box: ImageOcclusionBox) {
    if (disabled) return;
    event.stopPropagation();
    onSelectId(box.id);
    stageRef.current?.setPointerCapture(event.pointerId);
    const point = getRelativePercent(event.clientX, event.clientY);
    setInteraction({
      mode: "resize",
      boxId: box.id,
      startX: point.x,
      startY: point.y,
      origX: box.x,
      origY: box.y,
      origW: box.width,
      origH: box.height,
    });
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!interaction || disabled) return;
    const point = getRelativePercent(event.clientX, event.clientY);

    if (interaction.mode === "draw") {
      setInteraction({ ...interaction, currentX: point.x, currentY: point.y });
      return;
    }

    if (interaction.mode === "move") {
      const dx = point.x - interaction.startX;
      const dy = point.y - interaction.startY;
      const nextX = clampPercent(Math.min(100 - interaction.width, interaction.origX + dx));
      const nextY = clampPercent(Math.min(100 - interaction.height, interaction.origY + dy));
      onChange(
        occlusions.map((item) => (item.id === interaction.boxId ? { ...item, x: nextX, y: nextY } : item)),
      );
      return;
    }

    if (interaction.mode === "resize") {
      const dx = point.x - interaction.startX;
      const dy = point.y - interaction.startY;
      const nextW = Math.max(2, clampPercent(Math.min(100 - interaction.origX, interaction.origW + dx)));
      const nextH = Math.max(2, clampPercent(Math.min(100 - interaction.origY, interaction.origH + dy)));
      onChange(
        occlusions.map((item) => (item.id === interaction.boxId ? { ...item, width: nextW, height: nextH } : item)),
      );
    }
  }

  function handlePointerUp() {
    if (!interaction || disabled) {
      setInteraction(null);
      return;
    }
    if (interaction.mode === "draw") {
      const rect = normalizeDrawRect(interaction.startX, interaction.startY, interaction.currentX, interaction.currentY);
      if (rect.width >= 2 && rect.height >= 2) {
        const newBox: ImageOcclusionBox = {
          id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          label: "",
        };
        onChange([...occlusions, newBox]);
        onSelectId(newBox.id);
      }
    }
    setInteraction(null);
  }

  const draftRect =
    interaction?.mode === "draw"
      ? normalizeDrawRect(interaction.startX, interaction.startY, interaction.currentX, interaction.currentY)
      : null;

  return (
    <div
      ref={stageRef}
      className={`image-occlusion-stage${enlarged ? " is-enlarged" : ""}`}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setInteraction(null)}
    >
      <img
        src={imageUrl}
        alt="Image occlusion canvas"
        className={`image-occlusion-img${enlarged ? " is-enlarged" : ""}`}
        draggable={false}
      />

      {occlusions.map((box, index) => {
        const isSelected = box.id === selectedId;
        const isEditingText = box.id === editingTextId;
        const placeBelow = box.y < 18;
        return (
          <div
            key={box.id}
            data-occlusion-control
            data-occlusion-box={box.id}
            className={`image-occlusion-box${isSelected ? " is-selected" : ""}`}
            style={{
              left: `${box.x}%`,
              top: `${box.y}%`,
              width: `${box.width}%`,
              height: `${box.height}%`,
            }}
            onPointerDown={(event) => handleBoxPointerDown(event, box)}
            aria-label={`Occlusion mask ${index + 1}`}
          >
            {box.label?.trim() && <span className="image-occlusion-box-text">{box.label}</span>}

            <button
              type="button"
              data-occlusion-text-btn
              className={`image-occlusion-text-btn${isEditingText ? " is-active" : ""}`}
              disabled={disabled}
              onClick={(event) => {
                event.stopPropagation();
                onSelectId(box.id);
                onEditTextId(isEditingText ? null : box.id);
              }}
              aria-label={`Add or edit text on mask ${index + 1}`}
              title="Add question-only text over mask"
            >
              <Type size={10} aria-hidden="true" />
            </button>

            <button
              type="button"
              data-occlusion-delete
              className="image-occlusion-delete-btn"
              disabled={disabled}
              onClick={(event) => {
                event.stopPropagation();
                onChange(occlusions.filter((item) => item.id !== box.id));
                if (isSelected) onSelectId(null);
                if (isEditingText) onEditTextId(null);
              }}
              aria-label={`Remove mask ${index + 1}`}
              title="Remove mask"
            >
              ×
            </button>

            <span
              data-occlusion-resize
              className="image-occlusion-resize-handle"
              onPointerDown={(event) => handleResizePointerDown(event, box)}
              title="Drag to resize"
            />

            {isEditingText && (
              <div
                data-occlusion-popover
                className={`image-occlusion-text-popover${placeBelow ? " is-below" : ""}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
              >
                <input
                  type="text"
                  autoFocus
                  className="create-card-input"
                  aria-label="Mask text (shown on question only)"
                  placeholder="Hint text (hidden on answer)"
                  maxLength={200}
                  value={box.label ?? ""}
                  disabled={disabled}
                  onChange={(event) => {
                    const label = event.target.value;
                    onChange(occlusions.map((item) => (item.id === box.id ? { ...item, label } : item)));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === "Escape") {
                      event.preventDefault();
                      onEditTextId(null);
                    }
                  }}
                />
              </div>
            )}
          </div>
        );
      })}

      {draftRect && draftRect.width > 0.5 && draftRect.height > 0.5 && (
        <div
          className="image-occlusion-draft"
          style={{
            left: `${draftRect.x}%`,
            top: `${draftRect.y}%`,
            width: `${draftRect.width}%`,
            height: `${draftRect.height}%`,
          }}
        />
      )}
    </div>
  );
}

export function ImageOcclusionEditor({
  imageUrl,
  occlusions,
  onChange,
  disabled = false,
}: ImageOcclusionEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [enlargedOpen, setEnlargedOpen] = useState(false);

  useEffect(() => {
    if (!enlargedOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (editingTextId) setEditingTextId(null);
        else setEnlargedOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enlargedOpen, editingTextId]);

  return (
    <div className="image-occlusion-editor" data-testid="image-occlusion-editor">
      <div className="image-occlusion-toolbar">
        <span className="create-card-hint">
          Drag to mask · Click <Type size={11} style={{ verticalAlign: "middle" }} aria-hidden="true" /> on mask for text · {occlusions.length} mask{occlusions.length === 1 ? "" : "s"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="image-occlusion-enlarge-btn"
            onClick={() => setEnlargedOpen(true)}
            disabled={disabled}
            data-testid="image-occlusion-enlarge-btn"
          >
            <Maximize2 size={12} aria-hidden="true" />
            <span>Enlarge &amp; Mask</span>
          </button>
          {occlusions.length > 0 && (
            <button
              type="button"
              className="image-occlusion-clear-btn"
              onClick={() => {
                onChange([]);
                setSelectedId(null);
                setEditingTextId(null);
              }}
              disabled={disabled}
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      <OcclusionStage
        imageUrl={imageUrl}
        occlusions={occlusions}
        onChange={onChange}
        selectedId={selectedId}
        onSelectId={setSelectedId}
        editingTextId={editingTextId}
        onEditTextId={setEditingTextId}
        disabled={disabled}
      />

      {enlargedOpen && (
        <div
          className="image-occlusion-modal-backdrop"
          data-testid="image-occlusion-modal"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setEditingTextId(null);
              setEnlargedOpen(false);
            }
          }}
        >
          <section className="image-occlusion-modal" role="dialog" aria-modal="true" aria-label="Enlarged image occlusion editor">
            <header className="image-occlusion-modal-header">
              <div>
                <strong>Enlarged Image Occlusion</strong>
                <span className="create-card-hint" style={{ marginLeft: 10 }}>
                  Drag to mask · Click <Type size={11} style={{ verticalAlign: "middle" }} aria-hidden="true" /> on a mask to add question-only text
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {occlusions.length > 0 && (
                  <button
                    type="button"
                    className="image-occlusion-clear-btn"
                    onClick={() => {
                      onChange([]);
                      setSelectedId(null);
                      setEditingTextId(null);
                    }}
                    disabled={disabled}
                  >
                    Clear all
                  </button>
                )}
                <button
                  type="button"
                  className="image-occlusion-done-btn"
                  onClick={() => {
                    setEditingTextId(null);
                    setEnlargedOpen(false);
                  }}
                >
                  Done
                </button>
                <button
                  type="button"
                  className="image-occlusion-close-btn"
                  onClick={() => {
                    setEditingTextId(null);
                    setEnlargedOpen(false);
                  }}
                  aria-label="Close enlarged occlusion editor"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="image-occlusion-modal-body">
              <OcclusionStage
                imageUrl={imageUrl}
                occlusions={occlusions}
                onChange={onChange}
                selectedId={selectedId}
                onSelectId={setSelectedId}
                editingTextId={editingTextId}
                onEditTextId={setEditingTextId}
                disabled={disabled}
                enlarged
              />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
