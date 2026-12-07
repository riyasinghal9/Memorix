import { useId } from "react";
import type { FlowchartCardData, FlowchartNode } from "@flashcards/shared";

type FlowchartDiagramProps = {
  value: FlowchartCardData;
  getNodeLabel?: (node: FlowchartNode, index: number) => string;
};

const NODE_GAP = 20;
const LEVEL_GAP = 50;
const SIDE_PADDING = 16;
const SINGLE_NODE_MAX_WIDTH = 300;
const BRANCH_NODE_MAX_WIDTH = 240;
const DECISION_MAX_TEXT_WIDTH = 190;
const NODE_LINE_HEIGHT = 17;
const NODE_HORIZONTAL_PADDING = 28;
const NODE_VERTICAL_PADDING = 18;

export type DiagramNodePosition = {
  x: number;
  y: number;
  width: number;
  height: number;
  level: number;
};

export type DiagramEdgeGeometry = {
  key: string;
  fromNodeId: string;
  toNodeId: string;
  d: string;
  label?: string;
  labelX: number;
  labelY: number;
};

let measureContext: CanvasRenderingContext2D | null | undefined;

function measureTextWidth(text: string): number {
  if (!text) return 0;
  if (measureContext === undefined && typeof document !== "undefined") {
    measureContext = document.createElement("canvas").getContext("2d");
    if (measureContext) {
      measureContext.font = '650 12px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    }
  }
  if (measureContext) {
    return Math.ceil(measureContext.measureText(text).width) + 2;
  }
  return Math.ceil(text.length * 7.4);
}

export function getEdgeLabelWidth(label: string) {
  return Math.max(28, measureTextWidth(label) + 12);
}

function wrapLabel(label: string, maxTextWidth: number) {
  const raw = label.trim();
  if (!raw) return ["Add a label"];

  const paragraphs = raw.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }

    let line = "";
    for (const originalWord of words) {
      if (measureTextWidth(originalWord) > maxTextWidth) {
        if (line) {
          lines.push(line);
          line = "";
        }
        let chunk = "";
        for (const ch of originalWord) {
          if (chunk && measureTextWidth(chunk + ch) > maxTextWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        line = chunk;
      } else {
        const candidate = line ? `${line} ${originalWord}` : originalWord;
        if (line && measureTextWidth(candidate) > maxTextWidth) {
          lines.push(line);
          line = originalWord;
        } else {
          line = candidate;
        }
      }
    }
    if (line) lines.push(line);
  }

  return lines.length ? lines : ["Add a label"];
}

function getNodeSize(node: FlowchartNode, label: string, maxBoxWidth: number) {
  const isDecision = node.kind === "decision";
  const maxTextWidth = isDecision
    ? DECISION_MAX_TEXT_WIDTH
    : Math.max(120, maxBoxWidth - NODE_HORIZONTAL_PADDING);
  const lines = wrapLabel(label, maxTextWidth);
  const textWidth = Math.max(...lines.map((line) => measureTextWidth(line)), 40);

  if (isDecision) {
    const width = Math.max(100, textWidth * 1.45 + 34);
    return {
      width,
      height: Math.max(66, Math.ceil(width * 0.58), lines.length * NODE_LINE_HEIGHT + 44),
    };
  }

  return {
    width: Math.max(76, textWidth + NODE_HORIZONTAL_PADDING),
    height: Math.max(36, lines.length * NODE_LINE_HEIGHT + NODE_VERTICAL_PADDING),
  };
}

function layoutNodes(value: FlowchartCardData, getNodeLabel: (node: FlowchartNode, index: number) => string) {
  const remaining = new Set(value.nodes.map((node) => node.id));
  const levels: FlowchartNode[][] = [];
  while (remaining.size > 0) {
    const roots = value.nodes.filter((node) => (
      remaining.has(node.id)
      && !value.edges.some((edge) => edge.toNodeId === node.id && remaining.has(edge.fromNodeId))
    ));
    const level = roots.length ? roots : [value.nodes.find((node) => remaining.has(node.id))!];
    level.forEach((node) => remaining.delete(node.id));
    levels.push(level);
  }

  const sizeById = new Map<string, { width: number; height: number }>();
  const rowWidths = levels.map((level) => {
    const maxBoxWidth = level.length <= 1 ? SINGLE_NODE_MAX_WIDTH : BRANCH_NODE_MAX_WIDTH;
    level.forEach((node) => {
      const index = value.nodes.findIndex((item) => item.id === node.id);
      const label = getNodeLabel(node, index);
      sizeById.set(node.id, getNodeSize(node, label, maxBoxWidth));
    });
    return level.reduce((width, node) => width + (sizeById.get(node.id)?.width ?? 0), 0)
      + Math.max(0, level.length - 1) * NODE_GAP;
  });
  const levelById = new Map(levels.flatMap((level, index) => level.map((node) => [node.id, index] as const)));
  const loopEdgeCount = value.edges.filter((edge) => (
    (levelById.get(edge.toNodeId) ?? 0) <= (levelById.get(edge.fromNodeId) ?? 0)
  )).length;
  const width = Math.max(320, Math.max(...rowWidths) + SIDE_PADDING * 2 + loopEdgeCount * 14);
  const positions = new Map<string, DiagramNodePosition>();
  let top = 24;

  levels.forEach((level, levelIndex) => {
    const rowWidth = rowWidths[levelIndex];
    const tallestNode = Math.max(...level.map((node) => sizeById.get(node.id)?.height ?? 36));
    const left = (width - rowWidth) / 2;
    let nodeLeft = left;
    level.forEach((node, nodeIndex) => {
      const size = sizeById.get(node.id) ?? { width: 0, height: 36 };
      positions.set(node.id, {
        x: nodeLeft,
        y: top + (tallestNode - size.height) / 2,
        width: size.width,
        height: size.height,
        level: levelIndex,
      });
      nodeLeft += size.width + (nodeIndex < level.length - 1 ? NODE_GAP : 0);
    });
    top += tallestNode + LEVEL_GAP;
  });

  return { width, height: top + 24, positions };
}

export function computeDiagramGeometry(
  value: FlowchartCardData,
  getNodeLabel: (node: FlowchartNode, index: number) => string = (node) => node.label,
) {
  const layout = layoutNodes(value, getNodeLabel);
  let loopEdgeIndex = 0;
  const edges: DiagramEdgeGeometry[] = value.edges.flatMap((edge, index) => {
    const source = layout.positions.get(edge.fromNodeId);
    const target = layout.positions.get(edge.toNodeId);
    if (!source || !target) return [];

    if (target.level > source.level) {
      const sourceX = source.x + source.width / 2;
      const sourceY = source.y + source.height;
      const targetX = target.x + target.width / 2;
      const targetY = target.y;
      const curveY = sourceY + Math.max(18, (targetY - sourceY) / 2);
      return [{
        key: `${edge.fromNodeId}-${edge.toNodeId}-${index}`,
        fromNodeId: edge.fromNodeId,
        toNodeId: edge.toNodeId,
        d: `M ${sourceX} ${sourceY} C ${sourceX} ${curveY}, ${targetX} ${curveY}, ${targetX} ${targetY}`,
        label: edge.label?.trim(),
        labelX: (sourceX + targetX) / 2,
        labelY: (sourceY + targetY) / 2,
      }];
    }

    const sourceX = source.x + source.width;
    const sourceY = source.y + source.height / 2;
    const targetX = target.x + target.width;
    const targetY = target.y + target.height / 2;
    const routeX = layout.width - 18 - loopEdgeIndex * 14;
    loopEdgeIndex += 1;
    return [{
      key: `${edge.fromNodeId}-${edge.toNodeId}-${index}`,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      d: `M ${sourceX} ${sourceY} C ${routeX} ${sourceY}, ${routeX} ${targetY}, ${targetX} ${targetY}`,
      label: edge.label?.trim(),
      labelX: routeX,
      labelY: (sourceY + targetY) / 2,
    }];
  });

  return { width: layout.width, height: layout.height, positions: layout.positions, edges };
}

export function FlowchartDiagram({
  value,
  getNodeLabel = (node) => node.label,
}: FlowchartDiagramProps) {
  const markerId = `flowchart-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (value.nodes.length === 0) {
    return <div className="flowchart-diagram-empty">Add steps to see your flowchart.</div>;
  }

  const layout = computeDiagramGeometry(value, getNodeLabel);
  const edges = layout.edges;

  return (
    <div className="flowchart-diagram-scroll">
      <div className="flowchart-diagram-canvas" style={{ width: layout.width, height: layout.height }}>
        <svg
          className="flowchart-diagram-edges"
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label="Flowchart connections"
        >
          <defs>
            <marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
              <path d="M 0 0 L 8 4 L 0 8 z" />
            </marker>
          </defs>
          {edges.map((edge) => (
            <g key={edge.key}>
              <path d={edge.d} markerEnd={`url(#${markerId})`} />
              {edge.label && (
                <>
                  <rect
                    className="flowchart-diagram-edge-label-box"
                    x={edge.labelX - getEdgeLabelWidth(edge.label) / 2}
                    y={edge.labelY - 9}
                    width={getEdgeLabelWidth(edge.label)}
                    height="18"
                    rx="4"
                  />
                  <text className="flowchart-diagram-edge-label" x={edge.labelX} y={edge.labelY + 3.5}>{edge.label}</text>
                </>
              )}
            </g>
          ))}
        </svg>
        {value.nodes.map((node, index) => {
          const position = layout.positions.get(node.id);
          if (!position) return null;
          const label = getNodeLabel(node, index);
          return (
            <div
              key={node.id}
              className={`flowchart-diagram-node ${node.kind === "decision" ? "is-decision" : ""}`}
              style={{ left: position.x, top: position.y, width: position.width, height: position.height }}
              aria-label={node.kind === "decision" ? `Decision: ${label}` : label}
            >
              <strong>{label || "Add a label"}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}
