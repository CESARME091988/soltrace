// Layout for the money flow: five columns left to right, one edge per wallet
// pair, and everything under the value floor rolled into an Other node per
// column. Pure geometry — the canvas only draws what this returns.
import { tokenTone } from '@/lib/money-flow';
import { usd } from '@/lib/money-format';

export const COLUMNS = ['SOURCES', 'SUBJECT', 'HOP 1', 'HOP 2', 'FINAL'];

const COL_W = 236;
const ROW_H = 86;
const PAD_X = 62;
const PAD_Y = 58;
const MAX_PER_COLUMN = 14;

const radiusOf = (total, max) => {
  if (!(max > 0)) return 7;
  return Math.max(7, Math.min(21, 7 + 14 * Math.sqrt(Math.max(0, total) / max)));
};

export function buildFlowView(flow, { minUsd = 10000, showPrograms = false, vertical = false } = {}) {
  if (!flow?.nodes?.length) return null;
  const wallet = flow.wallet;
  const byId = new Map(flow.nodes.map(node => [node.id, node]));
  const allEdges = showPrograms
    ? flow.edges
    : [...flow.edges.filter(edge => !edge.program), ...(flow.swaps ?? [])];

  // The floor is the reader's instruction, never a suggestion: a transfer below it
  // is not drawn, and when nothing reaches it the view says so instead of quietly
  // showing everything again.
  const kept = allEdges.filter(edge => edge.usd >= minUsd);
  const below = allEdges.filter(edge => edge.usd < minUsd);
  if (minUsd > 0 && !kept.length) {
    const wallets = new Set();
    for (const edge of below) { wallets.add(edge.source); wallets.add(edge.target); }
    wallets.delete(wallet);
    return {
      wallet,
      nodes: [],
      edges: [],
      bounds: { width: 0, height: 0 },
      vertical,
      columns: COLUMNS.map((label, index) => ({ label, index, count: 0, at: PAD_X + index * COL_W })),
      hidden: { wallets: wallets.size, usd: below.reduce((sum, edge) => sum + edge.usd, 0), count: below.length },
      minUsd,
      maxUsd: 0,
      empty: true,
    };
  }
  const edges = kept;

  const used = new Set([wallet]);
  for (const edge of edges) { used.add(edge.source); used.add(edge.target); }
  const nodes = [...used].map(id => byId.get(id)).filter(Boolean);

  const out = new Map();
  for (const edge of edges) {
    const list = out.get(edge.source) ?? [];
    list.push(edge);
    out.set(edge.source, list);
  }
  const depth = new Map([[wallet, 0]]);
  const queue = [wallet];
  while (queue.length) {
    const id = queue.shift();
    for (const edge of out.get(id) ?? []) {
      if (depth.has(edge.target)) continue;
      depth.set(edge.target, depth.get(id) + 1);
      queue.push(edge.target);
    }
  }
  const inbound = new Set(edges.filter(edge => edge.target === wallet).map(edge => edge.source));

  // FINAL is only for a wallet that keeps the value: anything that sends value
  // onward inside the trace belongs in a hop column, never in FINAL.
  const columnOf = node => {
    if (node.id === wallet) return 1;
    if (inbound.has(node.id)) return 0;
    const forwards = (out.get(node.id) ?? []).length > 0;
    if (!forwards) return 4;
    const distance = depth.get(node.id) ?? 2;
    return distance <= 1 ? 2 : 3;
  };

  const hidden = below;
  const groups = new Map();
  for (const edge of hidden) {
    const target = byId.get(edge.target);
    const column = target ? columnOf(target) : 4;
    const source = used.has(edge.source) ? edge.source : wallet;
    const key = `${source}|${column}`;
    const entry = groups.get(key) ?? { source, column, usd: 0, count: 0, wallets: new Set() };
    entry.usd += edge.usd;
    entry.count += edge.count;
    entry.wallets.add(edge.target);
    groups.set(key, entry);
  }
  const otherNodes = new Map();
  for (const entry of groups.values()) {
    const aggregate = otherNodes.get(entry.column) ?? {
      id: `other:c${entry.column}`, column: entry.column, usd: 0, wallets: new Set(), count: 0,
    };
    aggregate.usd += entry.usd;
    aggregate.count += entry.count;
    for (const address of entry.wallets) aggregate.wallets.add(address);
    otherNodes.set(entry.column, aggregate);
  }

  const buckets = COLUMNS.map(() => []);
  for (const node of nodes) buckets[columnOf(node)].push(node);
  for (const list of buckets) list.sort((a, b) => (b.totalUsd ?? 0) - (a.totalUsd ?? 0));

  // A column taller than the canvas would shrink every node to a dot, so the
  // wallets past the cap join the Other node of their column.
  for (let column = 0; column < buckets.length; column += 1) {
    const extra = buckets[column].splice(MAX_PER_COLUMN);
    if (!extra.length) continue;
    const aggregate = otherNodes.get(column) ?? { id: `other:c${column}`, column, usd: 0, wallets: new Set(), count: 0 };
    for (const node of extra) {
      aggregate.usd += node.totalUsd ?? 0;
      aggregate.wallets.add(node.id);
      aggregate.count += node.count ?? 0;
    }
    otherNodes.set(column, aggregate);
  }

  for (const aggregate of otherNodes.values()) {
    buckets[aggregate.column].push({
      id: aggregate.id,
      address: '',
      label: `Other (${aggregate.wallets.size} wallet${aggregate.wallets.size === 1 ? '' : 's'}, ${compactEdge(aggregate.usd)})`,
      role: 'other',
      other: true,
      totalUsd: aggregate.usd,
      netUsd: 0,
      usd: aggregate.usd,
      wallets: aggregate.wallets.size,
      count: aggregate.count,
    });
  }
  for (const list of buckets) list.sort((a, b) => (b.totalUsd ?? 0) - (a.totalUsd ?? 0));

  const maxTotal = Math.max(...nodes.map(node => node.totalUsd ?? 0), 1);
  const rows = Math.max(...buckets.map(list => list.length), 1);
  const along = PAD_X * 2 + (COLUMNS.length - 1) * COL_W;
  // A small network would otherwise draw a thin band of tiny nodes inside a tall
  // canvas: the diagram is fitted to its container, so the canvas has to keep a
  // workable aspect ratio. Rows are spread apart, never stretched or rescaled,
  // and no figure changes.
  const across = Math.max(PAD_Y * 2 + (rows - 1) * ROW_H, Math.round(along * 0.62));
  const bounds = vertical ? { width: across, height: along } : { width: along, height: across };

  const placed = new Map();
  const point = (column, index, count) => {
    const forward = PAD_X + column * COL_W;
    const offset = (across - PAD_Y * 2 - (count - 1) * ROW_H) / 2;
    const side = PAD_Y + offset + index * ROW_H;
    return vertical ? { x: side, y: forward } : { x: forward, y: side };
  };

  const nodesOut = [];
  buckets.forEach((list, column) => {
    list.forEach((node, index) => {
      const spot = point(column, index, list.length);
      const placedNode = {
        ...node,
        column,
        x: spot.x,
        y: spot.y,
        r: node.other ? 9 : radiusOf(node.totalUsd ?? 0, maxTotal),
      };
      placed.set(node.id, placedNode);
      nodesOut.push(placedNode);
    });
  });

  const maxUsd = Math.max(...edges.map(edge => edge.usd), 1);
  const edgesOut = [];
  for (const edge of edges) {
    const from = placed.get(edge.source);
    const to = placed.get(edge.target);
    if (!from || !to) continue;
    const path = vertical
      ? `M${from.x},${from.y + from.r} C${from.x},${(from.y + to.y) / 2} ${to.x},${(from.y + to.y) / 2} ${to.x},${to.y - to.r}`
      : `M${from.x + from.r},${from.y} C${(from.x + to.x) / 2},${from.y} ${(from.x + to.x) / 2},${to.y} ${to.x - to.r},${to.y}`;
    edgesOut.push({
      ...edge,
      path,
      color: edge.swap ? '#a78bfa' : tokenTone(edge.symbol),
      width: 1.2 + 5.4 * (Math.log10(1 + edge.usd) / Math.log10(1 + maxUsd)),
      from,
      to,
    });
  }

  // Only the eight biggest flows carry a label; the rest read on hover.
  const labelled = new Set([...edgesOut].sort((a, b) => b.usd - a.usd).slice(0, 8).map(edge => edge.id));
  for (const edge of edgesOut) {
    const main = edge.tokens?.[0];
    const parts = [compactEdge(edge.usd), `${edge.count} transfer${edge.count === 1 ? '' : 's'}`, main?.symbol ?? edge.symbol];
    edge.label = parts.join(' · ');
    edge.showLabel = labelled.has(edge.id);
  }

  return {
    wallet,
    nodes: nodesOut,
    edges: edgesOut,
    bounds,
    vertical,
    columns: COLUMNS.map((label, index) => ({
      label,
      index,
      count: buckets[index].length,
      at: vertical ? PAD_X + index * COL_W : PAD_X + index * COL_W,
    })),
    hidden: {
      wallets: new Set([...otherNodes.values()].flatMap(node => [...node.wallets])).size,
      usd: [...otherNodes.values()].reduce((sum, node) => sum + node.usd, 0),
      count: below.length,
    },
    minUsd,
    maxUsd,
  };
}

// How many wallet nodes a value floor would leave on the canvas: the subject
// plus every wallet address on an edge at or above the floor.
export function countWalletNodes(flow, minUsd) {
  if (!flow?.nodes?.length) return 0;
  const kind = new Map(flow.nodes.map(node => [node.id, node.kind]));
  const ids = new Set([flow.wallet]);
  for (const edge of flow.edges) {
    if (edge.program || edge.usd < minUsd) continue;
    for (const id of [edge.source, edge.target]) if (kind.get(id) === 'wallet') ids.add(id);
  }
  for (const edge of flow.swaps ?? []) {
    if (edge.usd < minUsd) continue;
    for (const id of [edge.source, edge.target]) if (kind.get(id) === 'wallet') ids.add(id);
  }
  return ids.size;
}

// The default floor: the lowest one that keeps the graph at or under the node
// budget, so a busy wallet opens on a readable graph instead of a hairball.
export function autoFloorIndex(flow, floors, maxNodes = 12) {
  if (!flow?.nodes?.length) return Math.min(3, floors.length - 1);
  for (let index = 0; index < floors.length; index += 1) {
    if (countWalletNodes(flow, floors[index]) <= maxNodes) return index;
  }
  return floors.length - 1;
}

function compactEdge(value) {
  const number = Number(value) || 0;
  if (number >= 1e9) return `$${(number / 1e9).toFixed(1)}B`;
  if (number >= 1e6) return `$${(number / 1e6).toFixed(1)}M`;
  if (number >= 1e3) return `$${(number / 1e3).toFixed(1)}K`;
  return usd(number);
}

// Focus: the wallet, its direct edges, and the whole path back to the subject.
export function focusSets(view, address) {
  if (!view || !address) return null;
  const nodeIds = new Set([address]);
  const edgeIds = new Set();
  const parents = new Map();
  for (const edge of view.edges) {
    if (edge.source === address || edge.target === address) edgeIds.add(edge.id);
    const known = parents.get(edge.target);
    if (!known || known.usd < edge.usd) parents.set(edge.target, edge);
  }
  const path = [address];
  const guard = new Set([address]);
  let cursor = address;
  while (cursor !== view.wallet) {
    const edge = parents.get(cursor);
    if (!edge || guard.has(edge.source)) break;
    edgeIds.add(edge.id);
    nodeIds.add(edge.source);
    guard.add(edge.source);
    cursor = edge.source;
    path.unshift(cursor);
  }
  return { nodeIds, edgeIds, path };
}

export function pathFocus(view, path) {
  if (!view || !path) return null;
  return {
    nodeIds: new Set(path.nodeIds ?? []),
    edgeIds: new Set(path.edgeIds ?? []),
    path: path.nodeIds ?? [],
  };
}