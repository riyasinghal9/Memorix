import { useEffect, useState } from "react";
import type { FlowchartCardData, TableCardData, TableCellMerge } from "@flashcards/shared";
import { FlowchartDiagram } from "./FlowchartDiagram";

type FlowchartEditorProps = {
  value: FlowchartCardData;
  onChange: (value: FlowchartCardData) => void;
  disabled?: boolean;
};

export function FlowchartEditor({ value, onChange, disabled = false }: FlowchartEditorProps) {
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

    onChange({
      ...value,
      nodes: value.nodes.filter((node) => node.id !== nodeId),
      edges: [...remainingEdges, ...reconnectEdges],
    });
  }

  function addNode(kind: "process" | "decision" = "process", fromNodeId?: string) {
    const id = crypto.randomUUID();
    const sourceNodeId = fromNodeId ?? value.nodes[value.nodes.length - 1]?.id;
    const sourceNode = value.nodes.find((node) => node.id === sourceNodeId);
    const outgoingCount = value.edges.filter((edge) => edge.fromNodeId === sourceNodeId).length;
    const label = sourceNode?.kind === "decision"
      ? outgoingCount === 0 ? "Yes" : outgoingCount === 1 ? "No" : `Option ${outgoingCount + 1}`
      : undefined;
    onChange({
      ...value,
      nodes: [...value.nodes, { id, label: "", hideWholeNode: false, kind }],
      edges: sourceNodeId
        ? [...value.edges, { fromNodeId: sourceNodeId, toNodeId: id, label }]
        : value.edges,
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

  return (
    <div className="rich-card-editor">
      <p className="rich-card-help">Add steps or decisions, then connect them. Decision branches start with Yes and No; connect to existing steps to merge or loop back.</p>
      <div className="flowchart-node-list">
        {value.nodes.map((node, index) => {
          const outgoingEdges = value.edges.filter((edge) => edge.fromNodeId === node.id);
          const availableTargets = value.nodes.filter(
            (target) => target.id !== node.id && !outgoingEdges.some((edge) => edge.toNodeId === target.id),
          );
          return (
            <div className="flowchart-step" key={node.id}>
              <div className="flowchart-node-editor">
                <label className="flowchart-node-label">
                  <span>Step {index + 1}</span>
                  <input
                    className="create-card-input"
                    value={node.label}
                    maxLength={1000}
                    onChange={(event) => updateNode(node.id, { label: event.target.value })}
                    disabled={disabled}
                    placeholder="e.g. [Trigger] activates the receptor"
                  />
                </label>
                <label className="flowchart-node-kind">
                  <span>Shape</span>
                  <select
                    className="create-card-input"
                    value={node.kind ?? "process"}
                    onChange={(event) => updateNodeKind(node.id, event.target.value as "process" | "decision")}
                    disabled={disabled}
                  >
                    <option value="process">Step</option>
                    <option value="decision">Decision</option>
                  </select>
                </label>
                <div className="flowchart-node-actions">
                  <label className="flowchart-hide-toggle">
                    <input
                      type="checkbox"
                      checked={node.hideWholeNode}
                      onChange={(event) => updateNode(node.id, { hideWholeNode: event.target.checked })}
                      disabled={disabled}
                    />
                    Hide whole step
                  </label>
                  <button type="button" className="rich-card-add" onClick={() => addNode("process", node.id)} disabled={disabled}>
                    Add branch
                  </button>
                  <button type="button" className="rich-card-remove" onClick={() => removeNode(node.id)} disabled={disabled}>
                    Remove
                  </button>
                </div>
              </div>
              {(outgoingEdges.length > 0 || availableTargets.length > 0) && (
                <div className="flowchart-step-connections">
                  {outgoingEdges.map((edge) => {
                    const targetIndex = value.nodes.findIndex((target) => target.id === edge.toNodeId);
                    const edgeIndex = value.edges.indexOf(edge);
                    const validTargets = value.nodes.filter((target) => (
                      target.id !== node.id
                      && !outgoingEdges.some((otherEdge) => otherEdge !== edge && otherEdge.toNodeId === target.id)
                    ));
                    return (
                      <div className="flowchart-edge-row" key={`${edge.fromNodeId}-${edge.toNodeId}`}>
                        <select
                          className="create-card-input flowchart-edge-target"
                          value={edge.toNodeId}
                          onChange={(event) => onChange({
                            ...value,
                            edges: value.edges.map((item, itemIndex) => itemIndex === edgeIndex ? { ...item, toNodeId: event.target.value } : item),
                          })}
                          disabled={disabled}
                          aria-label={`Step ${index + 1} connection target`}
                        >
                          {validTargets.map((target) => (
                            <option key={target.id} value={target.id}>
                              → Step {value.nodes.findIndex((item) => item.id === target.id) + 1}
                            </option>
                          ))}
                        </select>
                        <input
                          className="create-card-input flowchart-edge-label"
                          value={edge.label ?? ""}
                          maxLength={100}
                          onChange={(event) => onChange({
                            ...value,
                            edges: value.edges.map((item, itemIndex) => itemIndex === edgeIndex ? { ...item, label: event.target.value } : item),
                          })}
                          disabled={disabled}
                          placeholder={node.kind === "decision" ? "Yes / No" : "Path label (optional)"}
                          aria-label={`Step ${index + 1} path label`}
                        />
                        <button
                          type="button"
                          onClick={() => onChange({
                            ...value,
                            edges: value.edges.filter((item) => item.fromNodeId !== edge.fromNodeId || item.toNodeId !== edge.toNodeId),
                          })}
                          disabled={disabled}
                          aria-label={`Remove connection from step ${index + 1} to step ${targetIndex + 1}`}
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                  {availableTargets.length > 0 && (
                    <select
                      className="flowchart-connect-select"
                      value=""
                      onChange={(event) => {
                        if (event.target.value) addConnection(node.id, event.target.value);
                      }}
                      disabled={disabled}
                      aria-label={`Connect step ${index + 1} to another step`}
                    >
                      <option value="">Connect to existing step…</option>
                      {availableTargets.map((target) => (
                        <option key={target.id} value={target.id}>
                          Step {value.nodes.findIndex((item) => item.id === target.id) + 1}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flowchart-add-actions">
        <button type="button" className="rich-card-add" onClick={() => addNode("process")} disabled={disabled}>
          {value.nodes.length ? "Add step" : "Add first step"}
        </button>
        <button type="button" className="rich-card-add" onClick={() => addNode("decision")} disabled={disabled}>
          Add decision
        </button>
      </div>
      {value.nodes.length > 0 && (
        <section className="flowchart-live-preview">
          <strong>Live diagram</strong>
          <FlowchartDiagram value={value} />
        </section>
      )}
    </div>
  );
}

type TableEditorProps = {
  value: TableCardData;
  onChange: (value: TableCardData) => void;
  disabled?: boolean;
};

export function TableEditor({ value, onChange, disabled = false }: TableEditorProps) {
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
      <div className="table-size-controls">
        <label>
          Rows
          <input
            className="create-card-input"
            type="number"
            min="1"
            max="100"
            value={rowCountInput}
            onChange={(event) => setRowCountInput(event.target.value)}
            onBlur={() => resizeTable(Number(rowCountInput), value.columns.length)}
            disabled={disabled}
          />
        </label>
        <label>
          Columns
          <input
            className="create-card-input"
            type="number"
            min="1"
            max="30"
            value={columnCountInput}
            onChange={(event) => setColumnCountInput(event.target.value)}
            onBlur={() => resizeTable(value.rows.length, Number(columnCountInput))}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="table-merge-toolbar">
        <p>{isSelectingCells ? "Click two opposite corners of the cells you want to merge." : "Select cells to merge or click a merged cell to unmerge it."}</p>
        <div>
          <button type="button" onClick={toggleCellSelection} disabled={disabled}>{isSelectingCells ? "Cancel selection" : "Select cells"}</button>
          <button type="button" onClick={mergeSelectedCells} disabled={disabled || !selectionHasMultipleCells || Boolean(selectionOverlapsMerge)}>Merge cells</button>
          <button type="button" onClick={unmergeSelectedCell} disabled={disabled || !selectedMerge}>Unmerge</button>
        </div>
      </div>
      {mergeMessage && <p className="table-merge-message" role="status">{mergeMessage}</p>}
      <div className={`rich-table-scroll${isSelectingCells ? " is-selecting" : ""}`}>
        <table className="rich-table-editor-grid">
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
                    <input
                      value={row[columnIndex] ?? ""}
                      maxLength={rowIndex === 0 ? 200 : 2000}
                      spellCheck
                      onChange={(event) => updateGridCell(rowIndex, columnIndex, event.target.value)}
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
      <p className="rich-card-help">Review OCR text for spelling and punctuation. You can edit every cell before saving.</p>
    </div>
  );
}
