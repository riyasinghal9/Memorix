import { useEffect, useId, useRef, useState } from "react";
import { Eye, EyeOff, Info, Link2, Plus, Trash2 } from "lucide-react";
import { sanitizePastedPlainText, type FlowchartCardData, type FlowchartEdge, type FlowchartNode, type TableCardData, type TableCellMerge } from "@flashcards/shared";
import { computeDiagramGeometry } from "./FlowchartDiagram";

type FlowchartEditorProps = {
  value: FlowchartCardData;
  onChange: (value: FlowchartCardData) => void;
  disabled?: boolean;
};

function maskBracketText(label: string) {
  return label.replace(/\[([^\]]+)\]/g, "_______");
}

type NodeRole = "start" | "decision" | "step" | "end";

function getNodeRole(
  node: FlowchartCardData["nodes"][number],
  edges: FlowchartCardData["edges"],
): { role: NodeRole; label: string } {
  const hasIncoming = edges.some((edge) => edge.toNodeId === node.id);
  const hasOutgoing = edges.some((edge) => edge.fromNodeId === node.id);
  if (!hasIncoming) return { role: "start", label: "Start" };
  if (node.kind === "decision") return { role: "decision", label: "Decision" };
  if (!hasOutgoing) return { role: "end", label: "End" };
  return { role: "step", label: "Step" };
}

export function FlowchartEditor({ value, onChange, disabled = false }: FlowchartEditorProps) {
  const markerId = `flowchart-editor-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() => value.nodes[0]?.id ?? null);
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [editingEdgeKey, setEditingEdgeKey] = useState<string | null>(null);
  const [previewQuizMode, setPreviewQuizMode] = useState(false);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const edgeInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFocusId = useRef<string | null>(null);

  useEffect(() => {
    if (selectedNodeId && !value.nodes.some((node) => node.id === selectedNodeId)) {
      setSelectedNodeId(value.nodes[0]?.id ?? null);
    }
    if (connectingFromId && !value.nodes.some((node) => node.id === connectingFromId)) {
      setConnectingFromId(null);
    }
  }, [value.nodes, selectedNodeId, connectingFromId]);

  useEffect(() => {
    const targetId = pendingFocusId.current;
    if (!targetId) return;
    const frameId = window.requestAnimationFrame(() => {
      const textarea = textareaRefs.current[targetId];
      if (textarea) {
        textarea.focus();
        const length = textarea.value.length;
        textarea.setSelectionRange(length, length);
        pendingFocusId.current = null;
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [value.nodes, selectedNodeId]);

  useEffect(() => {
    if (editingEdgeKey && edgeInputRef.current) {
      edgeInputRef.current.focus();
      edgeInputRef.current.select();
    }
  }, [editingEdgeKey]);

  function selectAndFocusNode(nodeId: string) {
    if (disabled || previewQuizMode) return;
    pendingFocusId.current = nodeId;
    setSelectedNodeId(nodeId);
  }

  function updateNode(nodeId: string, patch: Partial<FlowchartCardData["nodes"][number]>) {
    onChange({
      ...value,
      nodes: value.nodes.map((node) => node.id === nodeId ? { ...node, ...patch } : node),
    });
  }

  function removeNode(nodeId: string) {
    const incomingEdges = value.edges.filter((edge) => edge.toNodeId === nodeId);
    const outgoingEdges = value.edges.filter((edge) => edge.fromNodeId === nodeId);
    const remainingEdges = value.edges.filter((edge) => edge.fromNodeId !== nodeId && edge.toNodeId !== nodeId);
    const existingConnections = new Set(remainingEdges.map((edge) => `${edge.fromNodeId}:${edge.toNodeId}`));
    const reconnectEdges = incomingEdges.flatMap((incomingEdge) => outgoingEdges.flatMap((outgoingEdge) => {
      const connection = {
        fromNodeId: incomingEdge.fromNodeId,
        toNodeId: outgoingEdge.toNodeId,
        label: incomingEdge.label || outgoingEdge.label,
      };
      const key = `${connection.fromNodeId}:${connection.toNodeId}`;
      if (connection.fromNodeId === connection.toNodeId || existingConnections.has(key)) return [];
      existingConnections.add(key);
      return [connection];
    }));

    const remainingNodes = value.nodes.filter((node) => node.id !== nodeId);
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(remainingNodes[0]?.id ?? null);
    }
    if (connectingFromId === nodeId) {
      setConnectingFromId(null);
    }
    onChange({
      ...value,
      nodes: remainingNodes,
      edges: [...remainingEdges, ...reconnectEdges],
    });
  }

  function addNode(kind: "process" | "decision" = "process", fromNodeId?: string) {
    const id = crypto.randomUUID();
    const sourceNodeId = fromNodeId ?? selectedNodeId ?? value.nodes[value.nodes.length - 1]?.id;
    const sourceNode = value.nodes.find((node) => node.id === sourceNodeId);
    const outgoingCount = value.edges.filter((edge) => edge.fromNodeId === sourceNodeId).length;
    const label = sourceNode?.kind === "decision"
      ? outgoingCount === 0 ? "Yes" : outgoingCount === 1 ? "No" : `Option ${outgoingCount + 1}`
      : undefined;
    pendingFocusId.current = id;
    setSelectedNodeId(id);
    setConnectingFromId(null);
    onChange({
      ...value,
      nodes: [...value.nodes, { id, label: "", hideWholeNode: false, kind }],
      edges: sourceNodeId
        ? [...value.edges, { fromNodeId: sourceNodeId, toNodeId: id, label }]
        : value.edges,
    });
  }

  function applyStarter(template: "blank" | "linear" | "decision") {
    if (template === "blank") {
      addNode("process");
      return;
    }
    if (template === "linear") {
      const firstId = crypto.randomUUID();
      const secondId = crypto.randomUUID();
      const thirdId = crypto.randomUUID();
      pendingFocusId.current = firstId;
      setSelectedNodeId(firstId);
      onChange({
        nodes: [
          { id: firstId, label: "", hideWholeNode: false, kind: "process" },
          { id: secondId, label: "", hideWholeNode: false, kind: "process" },
          { id: thirdId, label: "", hideWholeNode: false, kind: "process" },
        ],
        edges: [
          { fromNodeId: firstId, toNodeId: secondId },
          { fromNodeId: secondId, toNodeId: thirdId },
        ],
      });
      return;
    }
    const decisionId = crypto.randomUUID();
    const yesId = crypto.randomUUID();
    const noId = crypto.randomUUID();
    pendingFocusId.current = decisionId;
    setSelectedNodeId(decisionId);
    onChange({
      nodes: [
        { id: decisionId, label: "", hideWholeNode: false, kind: "decision" },
        { id: yesId, label: "", hideWholeNode: false, kind: "process" },
        { id: noId, label: "", hideWholeNode: false, kind: "process" },
      ],
      edges: [
        { fromNodeId: decisionId, toNodeId: yesId, label: "Yes" },
        { fromNodeId: decisionId, toNodeId: noId, label: "No" },
      ],
    });
  }

  function addConnection(fromNodeId: string, toNodeId: string) {
    if (fromNodeId === toNodeId || value.edges.some((edge) => edge.fromNodeId === fromNodeId && edge.toNodeId === toNodeId)) return;
    const sourceNode = value.nodes.find((node) => node.id === fromNodeId);
    const outgoingCount = value.edges.filter((edge) => edge.fromNodeId === fromNodeId).length;
    const label = sourceNode?.kind === "decision"
      ? outgoingCount === 0 ? "Yes" : outgoingCount === 1 ? "No" : `Option ${outgoingCount + 1}`
      : undefined;
    onChange({
      ...value,
      edges: [...value.edges, { fromNodeId, toNodeId, label }],
    });
  }

  function updateNodeKind(nodeId: string, kind: "process" | "decision") {
    let branchIndex = 0;
    onChange({
      ...value,
      nodes: value.nodes.map((node) => node.id === nodeId ? { ...node, kind } : node),
      edges: value.edges.map((edge) => {
        if (edge.fromNodeId !== nodeId || kind !== "decision") return edge;
        branchIndex += 1;
        if (edge.label?.trim()) return edge;
        return { ...edge, label: branchIndex === 1 ? "Yes" : branchIndex === 2 ? "No" : `Option ${branchIndex}` };
      }),
    });
  }

  function updateEdgeLabel(fromNodeId: string, toNodeId: string, label: string) {
    onChange({
      ...value,
      edges: value.edges.map((edge) =>
        edge.fromNodeId === fromNodeId && edge.toNodeId === toNodeId ? { ...edge, label } : edge
      ),
    });
  }

  function removeEdge(fromNodeId: string, toNodeId: string) {
    onChange({
      ...value,
      edges: value.edges.filter((edge) => edge.fromNodeId !== fromNodeId || edge.toNodeId !== toNodeId),
    });
  }

  const aidNote = (
    <div className="flowchart-aid-note">
      <Info size={14} className="flowchart-aid-icon" aria-hidden="true" />
      <p className="flowchart-aid-text">
        <strong>Quick guide:</strong> Click any box to type, then press <kbd>Enter</kbd> or <strong>+</strong> below it to add the next layer (<kbd>Shift+Enter</kbd> for a new line). Use <strong>Decision</strong> to split paths, click any arrow to label it, use the link icon to merge paths, and wrap <code>[words]</code> in brackets or click the eye icon to hide answers.
      </p>
    </div>
  );

  if (value.nodes.length === 0) {
    return (
      <div className="rich-card-editor">
        {aidNote}
        <div className="flowchart-starter">
          <p className="rich-card-help">Choose a starting layout:</p>
          <div className="flowchart-starter-actions">
            <button type="button" className="rich-card-add" onClick={() => applyStarter("blank")} disabled={disabled}>
              + Start with 1 box
            </button>
            <button type="button" className="rich-card-add" onClick={() => applyStarter("linear")} disabled={disabled}>
              Linear flow (3 layers)
            </button>
            <button type="button" className="rich-card-add" onClick={() => applyStarter("decision")} disabled={disabled}>
              Yes / No decision
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedNode = value.nodes.find((node) => node.id === selectedNodeId) ?? null;
  const selectedRole = selectedNode ? getNodeRole(selectedNode, value.edges) : null;
  const selectedIsDecision = selectedNode?.kind === "decision";
  const canConnectFromSelected = selectedNode
    ? value.nodes.some((target) => (
      target.id !== selectedNode.id
      && !value.edges.some((edge) => edge.fromNodeId === selectedNode.id && edge.toNodeId === target.id)
    ))
    : false;

  const geometry = computeDiagramGeometry(
    value,
    previewQuizMode
      ? (node) => (node.hideWholeNode ? "________________" : maskBracketText(node.label))
      : (node) => node.label,
  );

  return (
    <div className="rich-card-editor">
      {aidNote}
      <div className="flowchart-canvas-toolbar">
        {connectingFromId ? (
          <div className="flowchart-connect-banner">
            <span>Click any highlighted box on the diagram to connect to it</span>
            <button type="button" className="flowchart-quiz-toggle" onClick={() => setConnectingFromId(null)}>
              Cancel
            </button>
          </div>
        ) : (
          <>
            <div className="flowchart-toolbar-left">
              {selectedNode && selectedRole ? (
                <>
                  <span className={`flowchart-step-badge is-${selectedRole.role}${selectedIsDecision ? " is-decision" : ""}`}>
                    {selectedRole.label}
                  </span>
                  <div className="flowchart-kind-toggle" role="group" aria-label="Selected box shape">
                    <button
                      type="button"
                      className={!selectedIsDecision ? "is-active" : undefined}
                      onClick={() => updateNodeKind(selectedNode.id, "process")}
                      disabled={disabled || previewQuizMode}
                    >
                      Step
                    </button>
                    <button
                      type="button"
                      className={selectedIsDecision ? "is-active is-decision" : undefined}
                      onClick={() => updateNodeKind(selectedNode.id, "decision")}
                      disabled={disabled || previewQuizMode}
                    >
                      Decision
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`flowchart-icon-btn${selectedNode.hideWholeNode ? " is-active" : ""}`}
                    aria-pressed={selectedNode.hideWholeNode}
                    title={selectedNode.hideWholeNode ? "Whole box hidden until reveal" : "Hide whole box until reveal"}
                    aria-label={selectedNode.hideWholeNode ? "Show whole box" : "Hide whole box"}
                    onClick={() => updateNode(selectedNode.id, { hideWholeNode: !selectedNode.hideWholeNode })}
                    disabled={disabled || previewQuizMode}
                  >
                    {selectedNode.hideWholeNode ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button
                    type="button"
                    className="flowchart-icon-btn"
                    title="Connect this box to another box on the diagram"
                    aria-label="Connect to another box"
                    onClick={() => setConnectingFromId(selectedNode.id)}
                    disabled={disabled || previewQuizMode || !canConnectFromSelected}
                  >
                    <Link2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="flowchart-icon-btn is-danger"
                    title="Remove selected box"
                    aria-label="Remove selected box"
                    onClick={() => removeNode(selectedNode.id)}
                    disabled={disabled || previewQuizMode}
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              ) : (
                <span className="flowchart-toolbar-hint">Click any box on the diagram to edit</span>
              )}
            </div>

            <div className="flowchart-toolbar-right">
              <button
                type="button"
                className={`flowchart-quiz-toggle${previewQuizMode ? " is-active" : ""}`}
                aria-pressed={previewQuizMode}
                onClick={() => {
                  setPreviewQuizMode((prev) => !prev);
                  setConnectingFromId(null);
                  setEditingEdgeKey(null);
                }}
              >
                {previewQuizMode ? "Back to edit" : "Preview blanks"}
              </button>
            </div>
          </>
        )}
      </div>

      <div
        className="flowchart-diagram-scroll flowchart-canvas-interactive"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setSelectedNodeId(null);
            setConnectingFromId(null);
            setEditingEdgeKey(null);
          }
        }}
      >
        <div
          className="flowchart-diagram-canvas"
          style={{ width: geometry.width, height: geometry.height }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedNodeId(null);
              setConnectingFromId(null);
              setEditingEdgeKey(null);
            }
          }}
        >
          <svg
            className="flowchart-diagram-edges"
            width={geometry.width}
            height={geometry.height}
            viewBox={`0 0 ${geometry.width} ${geometry.height}`}
            role="img"
            aria-label="Flowchart connections"
          >
            <defs>
              <marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
                <path d="M 0 0 L 8 4 L 0 8 z" />
              </marker>
            </defs>
            {geometry.edges.map((edge) => (
              <path key={edge.key} d={edge.d} markerEnd={`url(#${markerId})`} />
            ))}
          </svg>

          {!previewQuizMode && geometry.edges.map((edge) => {
            const edgeKey = `${edge.fromNodeId}:${edge.toNodeId}`;
            const isEditingEdge = editingEdgeKey === edgeKey;
            const isRelatedToSelected = selectedNodeId === edge.fromNodeId || selectedNodeId === edge.toNodeId;
            return (
              <div
                key={`pill-${edge.key}`}
                className={`flowchart-canvas-edge-pill${edge.label ? " has-label" : ""}${isRelatedToSelected ? " is-visible" : ""}`}
                style={{ left: edge.labelX, top: edge.labelY }}
                onClick={(event) => event.stopPropagation()}
              >
                {isEditingEdge ? (
                  <input
                    ref={edgeInputRef}
                    className="flowchart-canvas-edge-input"
                    value={edge.label ?? ""}
                    maxLength={100}
                    placeholder="Label"
                    aria-label="Arrow label"
                    onChange={(event) => updateEdgeLabel(edge.fromNodeId, edge.toNodeId, event.target.value)}
                    onBlur={() => setEditingEdgeKey(null)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === "Escape") {
                        event.preventDefault();
                        setEditingEdgeKey(null);
                      }
                    }}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      className="flowchart-canvas-edge-btn"
                      onClick={() => setEditingEdgeKey(edgeKey)}
                      disabled={disabled}
                      title="Click to edit arrow label"
                    >
                      {edge.label || "+ label"}
                    </button>
                    <button
                      type="button"
                      className="flowchart-canvas-edge-remove"
                      onClick={() => removeEdge(edge.fromNodeId, edge.toNodeId)}
                      disabled={disabled}
                      aria-label="Remove arrow"
                      title="Remove arrow"
                    >
                      ×
                    </button>
                  </>
                )}
              </div>
            );
          })}

          {previewQuizMode && geometry.edges.map((edge) => edge.label && (
            <div
              key={`preview-pill-${edge.key}`}
              className="flowchart-canvas-edge-pill has-label is-readonly"
              style={{ left: edge.labelX, top: edge.labelY }}
            >
              <span>{edge.label}</span>
            </div>
          ))}

          {value.nodes.map((node) => {
            const position = geometry.positions.get(node.id);
            if (!position) return null;
            const isDecision = node.kind === "decision";
            const isSelected = selectedNodeId === node.id && !previewQuizMode;
            const isConnectTarget = Boolean(
              connectingFromId
              && connectingFromId !== node.id
              && !value.edges.some((edge) => edge.fromNodeId === connectingFromId && edge.toNodeId === node.id),
            );
            const hasOutgoing = value.edges.some((edge) => edge.fromNodeId === node.id);
            const displayText = previewQuizMode
              ? (node.hideWholeNode ? "________________" : maskBracketText(node.label))
              : node.label;

            return (
              <div
                key={node.id}
                className={`flowchart-canvas-node-wrap${isSelected ? " is-selected" : ""}${!hasOutgoing ? " is-leaf" : ""}`}
                style={{ left: position.x, top: position.y, width: position.width, height: position.height }}
                onClick={(event) => {
                  event.stopPropagation();
                  if (disabled || previewQuizMode) return;
                  if (connectingFromId) {
                    if (isConnectTarget) {
                      addConnection(connectingFromId, node.id);
                      setConnectingFromId(null);
                    }
                    return;
                  }
                  selectAndFocusNode(node.id);
                }}
              >
                <div
                  className={`flowchart-diagram-node flowchart-canvas-node${isDecision ? " is-decision" : ""}${isSelected ? " is-selected" : ""}${isConnectTarget ? " is-connect-target" : ""}${node.hideWholeNode && !previewQuizMode ? " is-hidden-card" : ""}`}
                >
                  {isSelected && !connectingFromId ? (
                    <textarea
                      ref={(el) => { textareaRefs.current[node.id] = el; }}
                      className="flowchart-canvas-node-textarea"
                      value={node.label}
                      maxLength={1000}
                      disabled={disabled}
                      aria-label="Flowchart box text"
                      placeholder="Type here…"
                      onChange={(event) => updateNode(node.id, { label: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                          event.preventDefault();
                          addNode("process", node.id);
                        } else if (event.key === "Escape") {
                          setSelectedNodeId(null);
                        }
                      }}
                    />
                  ) : (
                    <strong className={!displayText.trim() ? "is-placeholder" : undefined}>
                      {displayText.trim() || "Click to type…"}
                    </strong>
                  )}
                </div>

                {node.hideWholeNode && !previewQuizMode && (
                  <span className="flowchart-node-hidden-badge" title="Whole box hidden until reveal">
                    <EyeOff size={10} />
                  </span>
                )}

                {!previewQuizMode && !connectingFromId && !disabled && (
                  <button
                    type="button"
                    className="flowchart-node-add-handle"
                    title={hasOutgoing ? "Add another branch below" : "Add next layer below"}
                    aria-label={hasOutgoing ? "Add another branch below" : "Add next layer below"}
                    onClick={(event) => {
                      event.stopPropagation();
                      addNode("process", node.id);
                    }}
                  >
                    <Plus size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

type TableEditorProps = {
  value: TableCardData;
  onChange: (value: TableCardData) => void;
  normalizePastedText?: boolean;
  disabled?: boolean;
};

export function TableEditor({ value, onChange, normalizePastedText = true, disabled = false }: TableEditorProps) {
  const [columnCountInput, setColumnCountInput] = useState(String(value.columns.length));
  const [rowCountInput, setRowCountInput] = useState(String(value.rows.length));
  const [selectionStart, setSelectionStart] = useState<{ rowIndex: number; columnIndex: number } | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<{ rowIndex: number; columnIndex: number } | null>(null);
  const [isSelectingCells, setIsSelectingCells] = useState(false);
  const [mergeMessage, setMergeMessage] = useState("");

  useEffect(() => setColumnCountInput(String(value.columns.length)), [value.columns.length]);
  useEffect(() => setRowCountInput(String(value.rows.length)), [value.rows.length]);

  const gridRows = [value.columns, ...value.rows];
  const merges = value.merges ?? [];
  const selection = selectionStart && selectionEnd ? {
    rowStart: Math.min(selectionStart.rowIndex, selectionEnd.rowIndex),
    rowEnd: Math.max(selectionStart.rowIndex, selectionEnd.rowIndex),
    columnStart: Math.min(selectionStart.columnIndex, selectionEnd.columnIndex),
    columnEnd: Math.max(selectionStart.columnIndex, selectionEnd.columnIndex),
  } : null;
  const selectedMerge = selectionStart && selectionEnd
    && selectionStart.rowIndex === selectionEnd.rowIndex
    && selectionStart.columnIndex === selectionEnd.columnIndex
    ? merges.find((merge) => merge.rowIndex === selectionStart.rowIndex && merge.columnIndex === selectionStart.columnIndex)
    : undefined;
  const selectionOverlapsMerge = selection && merges.some((merge) =>
    merge.rowIndex <= selection.rowEnd
    && merge.rowIndex + merge.rowSpan - 1 >= selection.rowStart
    && merge.columnIndex <= selection.columnEnd
    && merge.columnIndex + merge.columnSpan - 1 >= selection.columnStart
  );
  const selectionHasMultipleCells = selection
    && (selection.rowStart !== selection.rowEnd || selection.columnStart !== selection.columnEnd);

  function getCellMerge(rowIndex: number, columnIndex: number) {
    return merges.find((merge) =>
      rowIndex >= merge.rowIndex
      && rowIndex < merge.rowIndex + merge.rowSpan
      && columnIndex >= merge.columnIndex
      && columnIndex < merge.columnIndex + merge.columnSpan
    );
  }

  function updateGridCell(rowIndex: number, columnIndex: number, text: string) {
    const updatedGrid = gridRows.map((row) => [...row]);
    updatedGrid[rowIndex][columnIndex] = text;
    onChange({ ...value, columns: updatedGrid[0], rows: updatedGrid.slice(1) });
  }

  function selectCell(rowIndex: number, columnIndex: number) {
    const position = { rowIndex, columnIndex };
    if (isSelectingCells && selectionStart) {
      setSelectionEnd(position);
    } else {
      setSelectionStart(position);
      setSelectionEnd(position);
    }
    setMergeMessage("");
  }

  function toggleCellSelection() {
    setIsSelectingCells((selecting) => !selecting);
    setSelectionStart(null);
    setSelectionEnd(null);
    setMergeMessage("");
  }

  function mergeSelectedCells() {
    if (!selection || !selectionHasMultipleCells || selectionOverlapsMerge) return;
    const mergedText = gridRows
      .slice(selection.rowStart, selection.rowEnd + 1)
      .flatMap((row) => row.slice(selection.columnStart, selection.columnEnd + 1))
      .map((cell) => cell.trim())
      .filter(Boolean)
      .join(" / ");
    if (mergedText.length > 2000) {
      setMergeMessage("Merged content must fit within the 2,000-character cell limit.");
      return;
    }

    const updatedGrid = gridRows.map((row) => [...row]);
    for (let rowIndex = selection.rowStart; rowIndex <= selection.rowEnd; rowIndex += 1) {
      for (let columnIndex = selection.columnStart; columnIndex <= selection.columnEnd; columnIndex += 1) {
        updatedGrid[rowIndex][columnIndex] = rowIndex === selection.rowStart && columnIndex === selection.columnStart
          ? mergedText
          : "";
      }
    }
    const merge: TableCellMerge = {
      rowIndex: selection.rowStart,
      columnIndex: selection.columnStart,
      rowSpan: selection.rowEnd - selection.rowStart + 1,
      columnSpan: selection.columnEnd - selection.columnStart + 1,
    };
    onChange({
      ...value,
      columns: updatedGrid[0],
      rows: updatedGrid.slice(1),
      merges: [...merges, merge],
    });
    const mergedAnchor = { rowIndex: selection.rowStart, columnIndex: selection.columnStart };
    setSelectionStart(mergedAnchor);
    setSelectionEnd(mergedAnchor);
    setIsSelectingCells(false);
    setMergeMessage("");
  }

  function unmergeSelectedCell() {
    if (!selectedMerge) return;
    onChange({
      ...value,
      merges: merges.filter((merge) => merge !== selectedMerge),
    });
    setMergeMessage("Cells unmerged. The combined text remains in the top-left cell.");
  }

  function resizeTable(rowsCount: number, columnsCount: number) {
    const columnCount = Math.max(1, Math.min(30, columnsCount || 1));
    const rowCount = Math.max(1, Math.min(100, rowsCount || 1));
    const columns = Array.from({ length: columnCount }, (_, index) => value.columns[index] || `Column ${index + 1}`);
    const rows = Array.from({ length: rowCount }, (_, rowIndex) =>
      Array.from({ length: columnCount }, (_, columnIndex) => value.rows[rowIndex]?.[columnIndex] ?? "")
    );
    const gridRowCount = rowCount + 1;
    const merges = (value.merges ?? []).filter((merge) =>
      merge.rowIndex + merge.rowSpan <= gridRowCount
      && merge.columnIndex + merge.columnSpan <= columnCount
    );
    onChange({
      ...value,
      columns,
      rows,
      merges,
    });
    setIsSelectingCells(false);
    setSelectionStart(null);
    setSelectionEnd(null);
    setMergeMessage("");
  }

  return (
    <div className="rich-card-editor">
      <div className="table-editor-toolbar">
        <div className="table-size-controls">
          <div className="table-size-group">
            <span>Rows</span>
            <div className="table-stepper">
              <button
                type="button"
                className="table-stepper-btn"
                onClick={() => resizeTable(value.rows.length - 1, value.columns.length)}
                disabled={disabled || value.rows.length <= 1}
                aria-label="Remove row"
              >
                -
              </button>
              <input
                className="table-stepper-input"
                type="number"
                min="1"
                max="100"
                aria-label="Rows"
                value={rowCountInput}
                onChange={(event) => setRowCountInput(event.target.value)}
                onBlur={() => resizeTable(Number(rowCountInput), value.columns.length)}
                disabled={disabled}
              />
              <button
                type="button"
                className="table-stepper-btn"
                onClick={() => resizeTable(value.rows.length + 1, value.columns.length)}
                disabled={disabled || value.rows.length >= 100}
                aria-label="Add row"
              >
                +
              </button>
            </div>
          </div>
          <div className="table-size-group">
            <span>Cols</span>
            <div className="table-stepper">
              <button
                type="button"
                className="table-stepper-btn"
                onClick={() => resizeTable(value.rows.length, value.columns.length - 1)}
                disabled={disabled || value.columns.length <= 1}
                aria-label="Remove column"
              >
                -
              </button>
              <input
                className="table-stepper-input"
                type="number"
                min="1"
                max="30"
                aria-label="Columns"
                value={columnCountInput}
                onChange={(event) => setColumnCountInput(event.target.value)}
                onBlur={() => resizeTable(value.rows.length, Number(columnCountInput))}
                disabled={disabled}
              />
              <button
                type="button"
                className="table-stepper-btn"
                onClick={() => resizeTable(value.rows.length, value.columns.length + 1)}
                disabled={disabled || value.columns.length >= 30}
                aria-label="Add column"
              >
                +
              </button>
            </div>
          </div>
        </div>
        <div className="table-merge-actions">
          <button type="button" onClick={toggleCellSelection} disabled={disabled}>{isSelectingCells ? "Cancel" : "Select"}</button>
          <button type="button" onClick={mergeSelectedCells} disabled={disabled || !selectionHasMultipleCells || Boolean(selectionOverlapsMerge)}>Merge</button>
          <button type="button" onClick={unmergeSelectedCell} disabled={disabled || !selectedMerge}>Unmerge</button>
        </div>
      </div>
      {(isSelectingCells || mergeMessage) && (
        <p className="table-merge-message" role="status">
          {mergeMessage || "Click two opposite corners of the cells you want to merge."}
        </p>
      )}
      <div className={`rich-table-scroll${isSelectingCells ? " is-selecting" : ""}`}>
        <table className={`rich-table-editor-grid${value.columns.length >= 6 ? " is-wide-table" : ""}`}>
          <tbody>
            {gridRows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {value.columns.map((_, columnIndex) => {
                  const merge = getCellMerge(rowIndex, columnIndex);
                  if (merge && (merge.rowIndex !== rowIndex || merge.columnIndex !== columnIndex)) return null;
                  const Cell = rowIndex === 0 ? "th" : "td";
                  const isSelected = selection
                    && rowIndex >= selection.rowStart
                    && rowIndex <= selection.rowEnd
                    && columnIndex >= selection.columnStart
                    && columnIndex <= selection.columnEnd;
                  return (
                  <Cell
                    key={columnIndex}
                    rowSpan={merge?.rowSpan}
                    colSpan={merge?.columnSpan}
                    className={isSelected ? "is-selected" : undefined}
                    onClick={() => selectCell(rowIndex, columnIndex)}
                  >
                    <textarea
                      rows={1}
                      value={row[columnIndex] ?? ""}
                      maxLength={rowIndex === 0 ? 200 : 2000}
                      spellCheck
                      onChange={(event) => updateGridCell(rowIndex, columnIndex, event.target.value)}
                      onPaste={(event) => {
                        if (!normalizePastedText) return;
                        const plain = event.clipboardData.getData("text/plain");
                        if (!plain) return;
                        event.preventDefault();
                        const cleaned = sanitizePastedPlainText(plain);
                        const current = row[columnIndex] ?? "";
                        const start = event.currentTarget.selectionStart ?? current.length;
                        const end = event.currentTarget.selectionEnd ?? current.length;
                        updateGridCell(rowIndex, columnIndex, `${current.slice(0, start)}${cleaned}${current.slice(end)}`);
                      }}
                      disabled={disabled}
                      style={{ pointerEvents: isSelectingCells ? "none" : "auto" }}
                      aria-label={rowIndex === 0 ? `Column ${columnIndex + 1} heading` : `Row ${rowIndex}, column ${columnIndex + 1}`}
                      placeholder={rowIndex === 0 ? `Column ${columnIndex + 1}` : undefined}
                    />
                  </Cell>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {value.source === "ocr" && (
        <p className="rich-card-help">Review OCR text for spelling and punctuation before saving.</p>
      )}
    </div>
  );
}
