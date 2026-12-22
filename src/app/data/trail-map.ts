import { FieldExpedition, TrailNode } from './game.models';

export type TrailMapNodeState = 'visited' | 'current' | 'reachable' | 'future' | 'unreachable';
export type TrailMapEdgeState = 'walked' | 'reachable' | 'future' | 'unreachable';

export interface TrailMapNodeView {
  node: TrailNode;
  x: number;
  y: number;
  state: TrailMapNodeState;
  labelLines: string[];
}

export interface TrailMapEdgeView {
  fromId: string;
  toId: string;
  path: string;
  state: TrailMapEdgeState;
}

export interface TrailMapLayout {
  height: number;
  nodes: TrailMapNodeView[];
  edges: TrailMapEdgeView[];
}

function nodeX(index: number, rowSize: number): number {
  return rowSize === 1 ? 210 : 84 + (index * 252) / (rowSize - 1);
}

function labelLines(label: string): string[] {
  const words = label.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && `${line} ${word}`.length > 18) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function edgePath(from: TrailMapNodeView, to: TrailMapNodeView): string {
  const startY = from.y - 24;
  const endY = to.y + 24;
  const bend = (from.y - to.y) / 2;
  return `M ${from.x} ${startY} C ${from.x} ${startY - bend}, ${to.x} ${endY + bend}, ${to.x} ${endY}`;
}

export function createTrailMapLayout(expedition: FieldExpedition, availableNodeIds: readonly string[]): TrailMapLayout {
  const graphNodes = [expedition.trail.startNode, ...expedition.trail.rows.flat(), expedition.trail.backToCamp];
  const nodesById = new Map(graphNodes.map((node) => [node.id, node]));
  const reachableIds = new Set<string>();
  const visitDescendants = (nodeId: string): void => {
    if (reachableIds.has(nodeId)) return;
    reachableIds.add(nodeId);
    nodesById.get(nodeId)?.connectsTo.forEach(visitDescendants);
  };
  visitDescendants(expedition.currentNodeId);

  const positions = new Map<string, { x: number; y: number }>();
  const backRow = expedition.trail.backToCamp.row;
  const rowsFromTop = [
    [expedition.trail.backToCamp],
    ...[...expedition.trail.rows].reverse(),
    [expedition.trail.startNode],
  ];
  rowsFromTop.forEach((row) => row.forEach((node, index) => {
    positions.set(node.id, { x: nodeX(index, row.length), y: 55 + (backRow - node.row) * 116 });
  }));

  const visitedIds = new Set(expedition.visitedNodeIds);
  const availableIds = new Set(availableNodeIds);
  const nodes = rowsFromTop.flat().map((node): TrailMapNodeView => {
    const position = positions.get(node.id)!;
    const state: TrailMapNodeState = node.id === expedition.currentNodeId
      ? 'current'
      : visitedIds.has(node.id)
        ? 'visited'
        : availableIds.has(node.id)
          ? 'reachable'
          : reachableIds.has(node.id)
            ? 'future'
            : 'unreachable';
    return { node, ...position, state, labelLines: labelLines(node.label) };
  });
  const viewsById = new Map(nodes.map((node) => [node.node.id, node]));
  const edges = graphNodes.flatMap((node) => node.connectsTo.flatMap((targetId) => {
    const from = viewsById.get(node.id);
    const to = viewsById.get(targetId);
    if (!from || !to) return [];
    const walked = visitedIds.has(node.id) && visitedIds.has(targetId);
    const state: TrailMapEdgeState = walked
      ? 'walked'
      : node.id === expedition.currentNodeId && availableIds.has(targetId)
        ? 'reachable'
        : reachableIds.has(node.id) && reachableIds.has(targetId)
          ? 'future'
          : 'unreachable';
    return [{ fromId: node.id, toId: targetId, path: edgePath(from, to), state }];
  }));

  return {
    height: 55 + (backRow + 2) * 116,
    nodes,
    edges,
  };
}