import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from './game-data';
import { createFieldDay, nextTrailNodes } from './expedition-system';
import { createOutboundJourney } from './trip-system';
import { createTrailMapLayout } from './trail-map';

const activeExpedition = () => {
  const outbound = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 2, 441);
  return createFieldDay({ ...outbound, stage: 'basecamp' }, 1, 992, ['savanna']).expedition!;
};

describe('trail map layout', () => {
  it('creates one SVG node per graph node and one curved line per graph edge', () => {
    const expedition = activeExpedition();
    const layout = createTrailMapLayout(expedition, nextTrailNodes(expedition).map((node) => node.id));
    const graphNodes = [expedition.trail.startNode, ...expedition.trail.rows.flat(), expedition.trail.backToCamp];
    const graphEdges = graphNodes.reduce((count, node) => count + node.connectsTo.length, 0);

    expect(layout.nodes).toHaveLength(graphNodes.length);
    expect(layout.edges).toHaveLength(graphEdges);
    expect(layout.nodes.find(({ node }) => node.id === expedition.trail.startNode.id)?.y)
      .toBeGreaterThan(layout.nodes.find(({ node }) => node.id === expedition.trail.backToCamp.id)!.y);
    expect(layout.edges.every(({ path }) => path.startsWith('M ') && path.includes(' C '))).toBe(true);
    expect(layout.nodes.every(({ x }) => x >= 84 && x <= 336)).toBe(true);
  });

  it('marks walked, current, reachable, future, and unreachable states from the selected route', () => {
    const expedition = activeExpedition();
    const first = expedition.trail.rows[0][0];
    const onTrail = {
      ...expedition,
      currentNodeId: first.id,
      currentRow: first.row,
      visitedNodeIds: [expedition.trail.startNode.id, first.id],
    };
    const availableIds = nextTrailNodes(onTrail).map((node) => node.id);
    const layout = createTrailMapLayout(onTrail, availableIds);
    const stateById = new Map(layout.nodes.map(({ node, state }) => [node.id, state]));

    expect(stateById.get(expedition.trail.startNode.id)).toBe('visited');
    expect(stateById.get(first.id)).toBe('current');
    expect([...stateById.entries()].filter(([, state]) => state === 'reachable').map(([id]) => id).sort())
      .toEqual([...availableIds].sort());
    expect(stateById.get(expedition.trail.rows[0][1].id)).toBe('unreachable');
    expect([...stateById.values()]).toContain('future');
    expect(layout.edges.some(({ state }) => state === 'walked')).toBe(true);
    expect(layout.edges.some(({ state }) => state === 'reachable')).toBe(true);
    expect(layout.edges.some(({ state }) => state === 'unreachable')).toBe(true);
  });

  it('keeps the current node current and hides reachable steps when no trail nodes are available', () => {
    const expedition = activeExpedition();
    const first = expedition.trail.rows[0][0];
    const onTrail = {
      ...expedition,
      currentNodeId: first.id,
      currentRow: first.row,
      visitedNodeIds: [expedition.trail.startNode.id, first.id],
    };
    const layout = createTrailMapLayout(onTrail, []);
    const stateById = new Map(layout.nodes.map(({ node, state }) => [node.id, state]));

    expect(stateById.get(first.id)).toBe('current');
    expect([...stateById.values()]).not.toContain('reachable');
    expect(layout.edges.every(({ state }) => state !== 'reachable')).toBe(true);
    expect(nextTrailNodes(onTrail).every((node) => stateById.get(node.id) === 'future')).toBe(true);
  });
});