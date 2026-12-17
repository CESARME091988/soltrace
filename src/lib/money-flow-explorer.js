import { layoutFlow } from './money-flow-map.js';
import { numeric, optionalNumber } from './number-guard.js';

// One number guard for the whole app, re-exported here because this module was
// its first home and every caller already imports it from this path.
export { numeric, optionalNumber };

// The money flow explorer model: one reconciled transfer leg in, one drawable,
// filterable, replayable financial map out.
//
// Everything here is pure. The component owns state and pixels; this module owns
// the financial order of operations, so the drawing, the playback, the ranked
// paths, the population line, the evidence list and the export all read the same
// numbers.
//
// The order is fixed and never varies:
//
//   1. eligibility   a leg the reader excluded is not in the population at all
//   2. threshold     individual leg value, or aggregated relationship value
//   3. aggregation   one directed edge per wallet pair, carrying its own events
//   4. ranking       paths are ranked over the filtered edges
//   5. presentation  density, grouping, geometry and label placement
//
// A presentation limit never changes a financial figure, and a display filter
// never changes the investigation totals held above this component.

export const FLOW_MODES = ['individual', 'relationship'];
export const DENSITIES = ['smart', 10, 25, 50, 'all'];
export const SIZE_MODES = ['usd', 'transfers', 'transactions', 'asset'];

// A transfer whose time is unknown can never be placed on a timeline, so it is
// counted, disclosed, and shown only in the full (unplayed) view.
export const UNTIMED = 'untimed';

// A number is a number. `Number(null)` is 0 and `Number(true)` is 1, so coercing
// blindly turns "no date chosen" into Unix zero and "no price" into a priced leg
// worth nothing. Null, undefined, blank strings, whitespace and booleans are
// absent; a real zero stays a real zero wherever the field allows one.
const num = (value, fallback = 0) => (numeric(value) ? Number(value) : fallback);

// The initial filter state of a freshly opened investigation. The component
// starts from exactly this object, and the regression tests start from it too,
// so the first render and the tests can never drift apart.
export const initialFilters = ({ includeChurn = false, scope = 'direct' } = {}) => ({
  mode: 'individual', minIndividual: 0, minRelationship: 0, asset: '', search: '',
  directions: ['in', 'out'], price: ['exact', 'nearest', 'unpriced'],
  entities: false, bridge: false, churn: !!includeChurn, flash: false, from: null, to: null,
  // Direct flow is the default: only movements with a real subject endpoint.
  // Expanded context adds the eligible transaction-context relationships.
  scope,
});

// The movement basis is one decision, made once, above every surface. A chart
// that receives a new basis adopts it and keeps the reader's own filters.
export const withBasis = (filters, includeChurn) => (
  !!filters?.churn === !!includeChurn ? filters : { ...filters, churn: !!includeChurn }
);

// A round-trip filter change the reader made, or null when the filter did not
// change. Applying the module's basis goes through withBasis above and is never
// an intent: reporting it back is what made the basis oscillate.
export const churnIntent = (previous, next) => (!!next?.churn === !!previous?.churn ? null : !!next.churn);

export function legDirection(leg, wallet) {
  if (!leg) return 'context';
  if (leg.to === wallet && leg.from !== wallet) return 'in';
  if (leg.from === wallet && leg.to !== wallet) return 'out';
  if (leg.from === wallet && leg.to === wallet) return 'self';
  return 'context';
}

// One canonical, deterministic identity per leg. Two rows that describe the same
// transfer collapse to one leg, so no transfer is ever counted twice merely
// because it arrived from two reads.
export const legId = leg => [
  leg.signature ?? leg.sig ?? '',
  leg.hopIndex ?? leg.hop_index ?? 0,
  leg.mint ?? '',
  leg.from ?? '',
  leg.to ?? '',
].join('|');

export function normalizeLegs(legs, wallet) {
  const seen = new Map();
  for (const raw of legs ?? []) {
    if (!raw) continue;
    const id = legId(raw);
    if (seen.has(id)) continue;
    // A leg with no stored value is unpriced. It is never a priced leg worth
    // zero: an unpriced transfer has no dollar figure at all.
    const usd = optionalNumber(raw.usd);
    const priced = raw.priced !== false && usd != null && raw.confidence !== 'unpriced';
    seen.set(id, {
      id,
      signature: String(raw.signature ?? raw.sig ?? ''),
      hopIndex: num(raw.hopIndex ?? raw.hop_index, 0),
      from: String(raw.from ?? raw.from_address ?? ''),
      to: String(raw.to ?? raw.to_address ?? ''),
      usd: priced ? usd : null,
      priced,
      symbol: raw.symbol || 'SOL',
      mint: String(raw.mint ?? ''),
      amount: optionalNumber(raw.amount),
      time: num(raw.time ?? raw.block_time, 0),
      confidence: raw.confidence ?? '',
      source: raw.source ?? '',
      churn: !!raw.churn,
      program: !!raw.program,
      bridge: !!raw.bridge,
      entity: !!raw.entity,
      direction: legDirection(raw, wallet),
    });
  }
  return [...seen.values()];
}

const matchesSearch = (leg, needle, labels) => {
  if (!needle) return true;
  const text = needle.trim().toLowerCase();
  if (!text) return true;
  return [leg.from, leg.to, labels?.get?.(leg.from), labels?.get?.(leg.to)]
    .filter(Boolean)
    .some(value => String(value).toLowerCase().includes(text));
};

// Steps 1 and 2: eligibility, then the threshold, in the mode the reader chose.
// The two thresholds are different questions and are never swapped silently.
export function filterPopulation(legs, filters = {}, wallet, labels = null) {
  const mode = FLOW_MODES.includes(filters.mode) ? filters.mode : 'individual';
  const minIndividual = Math.max(0, num(filters.minIndividual, 0));
  const minRelationship = Math.max(0, num(filters.minRelationship, 0));
  const directions = filters.directions ?? ['in', 'out'];
  const price = filters.price ?? ['exact', 'nearest', 'unpriced'];
  // An unset boundary is unset, not 1970. An empty date field therefore leaves
  // the range open instead of excluding every transfer in the investigation.
  const from = optionalNumber(filters.from);
  const to = optionalNumber(filters.to);

  const excluded = { count: 0, usd: 0, unpriced: 0, wallets: new Set(), reasons: {} };
  const reject = (leg, reason) => {
    excluded.count += 1;
    if (leg.priced) excluded.usd += leg.usd ?? 0;
    else excluded.unpriced += 1;
    excluded.wallets.add(leg.from);
    excluded.wallets.add(leg.to);
    excluded.reasons[reason] = (excluded.reasons[reason] ?? 0) + 1;
  };

  const eligible = [];
  for (const leg of legs ?? []) {
    // Programs and token accounts are infrastructure, not counterparties.
    if (leg.program && !filters.programs) { reject(leg, 'program'); continue; }
    if (leg.churn && !filters.churn) { reject(leg, 'churn'); continue; }
    if (filters.asset && leg.mint !== filters.asset) { reject(leg, 'asset'); continue; }
    if (!matchesSearch(leg, filters.search, labels)) { reject(leg, 'search'); continue; }
    // A direction filter asks about movement between parties. A self-transfer
    // and a third-party leg are neither inbound nor outbound, so the filter does
    // not apply to them; they are counted and disclosed separately instead.
    if (leg.direction !== 'context' && leg.direction !== 'self' && !directions.includes(leg.direction)) { reject(leg, 'direction'); continue; }
    if (filters.entities && !leg.entity) { reject(leg, 'entity'); continue; }
    if (filters.bridge && !leg.bridge) { reject(leg, 'bridge'); continue; }
    if (filters.flash && !leg.churn) { reject(leg, 'flash'); continue; }
    const confidence = leg.priced ? (leg.confidence === 'nearest' ? 'nearest' : 'exact') : 'unpriced';
    if (!price.includes(confidence)) { reject(leg, 'price'); continue; }
    // A leg with no time is excluded by a time range, and the exclusion is
    // counted rather than hidden: the range cannot be checked against it.
    if ((from != null || to != null) && !leg.time) { reject(leg, 'time'); continue; }
    if (from != null && leg.time < from) { reject(leg, 'time'); continue; }
    if (to != null && leg.time > to) { reject(leg, 'time'); continue; }
    if (mode === 'individual' && minIndividual > 0) {
      // An unpriced leg has no dollar value to compare, so a dollar floor never
      // admits it and never values it at zero.
      if (!leg.priced || (leg.usd ?? 0) < minIndividual) { reject(leg, 'individual'); continue; }
    }
    eligible.push(leg);
  }

  let kept = eligible;
  if (mode === 'relationship' && minRelationship > 0) {
    // The relationship is the sum of its own qualifying legs. The floor is
    // applied after aggregation, and a relationship is kept whole or not at all.
    const groups = new Map();
    for (const leg of eligible) {
      const key = `${leg.from}>${leg.to}`;
      const entry = groups.get(key) ?? { total: 0, legs: [] };
      if (leg.priced) entry.total += leg.usd ?? 0;
      entry.legs.push(leg);
      groups.set(key, entry);
    }
    kept = [];
    for (const entry of groups.values()) {
      if (entry.total >= minRelationship) kept.push(...entry.legs);
      else for (const leg of entry.legs) reject(leg, 'relationship');
    }
  }

  return {
    mode,
    legs: kept,
    excluded: {
      count: excluded.count,
      usd: excluded.usd,
      unpriced: excluded.unpriced,
      wallets: excluded.wallets.size,
      reasons: excluded.reasons,
    },
  };
}

const emptyNode = (id, wallet) => ({
  id,
  address: id,
  inUsd: 0,
  outUsd: 0,
  count: 0,
  unpriced: 0,
  first: 0,
  last: 0,
  transactions: new Set(),
  direction: id === wallet ? 'subject' : 'none',
});

// Step 3: one directed edge per wallet pair, each carrying its own events.
export function aggregate(legs, wallet) {
  const edges = new Map();
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, emptyNode(id, wallet));
    return nodes.get(id);
  };
  node(wallet);

  for (const leg of legs ?? []) {
    if (!leg.from || !leg.to || leg.from === leg.to) continue;
    const id = `${leg.from}>${leg.to}`;
    let edge = edges.get(id);
    if (!edge) {
      edge = {
        id,
        source: leg.from,
        target: leg.to,
        usd: 0,
        unpriced: 0,
        count: 0,
        transactions: new Set(),
        first: 0,
        last: 0,
        untimed: 0,
        bridge: false,
        program: false,
        direction: legDirection(leg, wallet),
        tokens: new Map(),
        events: [],
      };
      edges.set(id, edge);
    }
    edge.count += 1;
    if (leg.priced) edge.usd += leg.usd ?? 0;
    else edge.unpriced += 1;
    if (leg.bridge) edge.bridge = true;
    if (leg.program) edge.program = true;
    edge.transactions.add(leg.signature);
    if (leg.time) {
      edge.first = edge.first ? Math.min(edge.first, leg.time) : leg.time;
      edge.last = Math.max(edge.last, leg.time);
    } else {
      edge.untimed += 1;
    }
    const token = edge.tokens.get(leg.symbol) ?? { symbol: leg.symbol, usd: 0, count: 0 };
    if (leg.priced) token.usd += leg.usd ?? 0;
    token.count += 1;
    edge.tokens.set(leg.symbol, token);
    edge.events.push(leg);

    const from = node(leg.from);
    const to = node(leg.to);
    from.count += 1;
    to.count += 1;
    if (leg.priced) {
      from.outUsd += leg.usd ?? 0;
      to.inUsd += leg.usd ?? 0;
    } else {
      from.unpriced += 1;
      to.unpriced += 1;
    }
    for (const side of [from, to]) {
      if (leg.time) {
        side.first = side.first ? Math.min(side.first, leg.time) : leg.time;
        side.last = Math.max(side.last, leg.time);
      }
      side.transactions.add(leg.signature);
    }
  }

  // Deterministic event order: time first, then the canonical identity. Equal
  // timestamps therefore replay in the same order on every run.
  for (const edge of edges.values()) {
    edge.events.sort((a, b) => (a.time - b.time) || a.id.localeCompare(b.id));
    // Financial precision is preserved through aggregation. Rounding here would
    // make ten legs of $100.004 sum to $1,000.00 instead of $1,000.04.
    edge.tokens = [...edge.tokens.values()].sort((a, b) => b.usd - a.usd);
  }
  for (const entry of nodes.values()) {
    if (entry.id === wallet) entry.direction = 'subject';
    else if (entry.inUsd > 0 && entry.outUsd > 0) entry.direction = 'bidirectional';
    else if (entry.inUsd > 0) entry.direction = 'in';
    else if (entry.outUsd > 0) entry.direction = 'out';
    entry.totalUsd = entry.inUsd + entry.outUsd;
    entry.transactionCount = entry.transactions.size;
  }

  // Which column a wallet belongs in, read from the graph itself: a wallet the
  // subject paid is downstream of it, a wallet that paid the subject is upstream,
  // and a wallet that received and then forwarded value is an intermediate.
  const forward = new Map();
  const backward = new Map();
  for (const edge of edges.values()) {
    if (!forward.has(edge.source)) forward.set(edge.source, []);
    forward.get(edge.source).push(edge.target);
    if (!backward.has(edge.target)) backward.set(edge.target, []);
    backward.get(edge.target).push(edge.source);
  }
  const reach = (links, start) => {
    const seen = new Set();
    const queue = [start];
    while (queue.length) {
      const id = queue.shift();
      for (const next of links.get(id) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
    return seen;
  };
  const downstream = reach(forward, wallet);
  const upstream = reach(backward, wallet);
  for (const entry of nodes.values()) {
    if (entry.id === wallet) { entry.column = 'subject'; continue; }
    const forwards = (forward.get(entry.id) ?? []).some(id => id !== wallet);
    if (downstream.has(entry.id)) entry.column = forwards ? 'intermediate' : 'destinations';
    else if (upstream.has(entry.id)) entry.column = forwards ? 'intermediate' : 'sources';
    else entry.column = forwards ? 'intermediate' : 'destinations';
  }

  return {
    edges: [...edges.values()].sort((a, b) => b.usd - a.usd || a.id.localeCompare(b.id)),
    nodes: [...nodes.values()].sort((a, b) => b.totalUsd - a.totalUsd || a.id.localeCompare(b.id)),
  };
}

// Step 4: paths from the subject, ranked over the filtered population. The
// traversal is bounded by depth and by a visited-path budget, and the bound is
// reported so a reader knows the ranking is a bounded analysis, never a proof
// that no larger route exists.
export function rankPaths(edges, { wallet, maxDepth = 4, budget = 800 } = {}) {
  const out = new Map();
  for (const edge of edges ?? []) {
    const list = out.get(edge.source) ?? [];
    list.push(edge);
    out.set(edge.source, list);
  }
  for (const list of out.values()) list.sort((a, b) => b.usd - a.usd || a.id.localeCompare(b.id));

  const paths = [];
  let visited = 0;
  let truncated = false;
  const walk = (id, trail, seen, value) => {
    if (visited >= budget) { truncated = true; return; }
    visited += 1;
    const next = (out.get(id) ?? []).filter(edge => !seen.has(edge.target));
    if (trail.length && (!next.length || trail.length >= maxDepth)) {
      paths.push({
        id: `path:${trail.map(edge => edge.id).join('|')}`,
        edgeIds: trail.map(edge => edge.id),
        nodeIds: [wallet, ...trail.map(edge => edge.target)],
        usd: value,
        hops: trail.length,
        start: Math.min(...trail.map(edge => edge.first || 0)) || 0,
        end: Math.max(...trail.map(edge => edge.last || 0)) || 0,
      });
      return;
    }
    if (trail.length >= maxDepth) return;
    for (const edge of next) walk(edge.target, [...trail, edge], new Set([...seen, edge.target]), Math.min(value, edge.usd));
  };
  walk(wallet, [], new Set([wallet]), Infinity);

  // Rank first, then present. A caller's display limit never decides which path
  // is the largest eligible one.
  paths.sort((a, b) => b.usd - a.usd || a.id.localeCompare(b.id));
  return { paths, visited, truncated };
}

// Node magnitude for the selected size mode. Asset quantity is only ever used
// when one asset is selected: quantities of two assets are never summed.
export function sizeMetricOf(node, edges, mode, asset = '') {
  if (mode === 'transfers') return node.count ?? 0;
  if (mode === 'transactions') return node.transactionCount ?? 0;
  if (mode === 'asset') {
    if (!asset) return 0;
    let total = 0;
    for (const edge of edges ?? []) {
      if (edge.source !== node.id && edge.target !== node.id) continue;
      for (const leg of edge.events) if (leg.mint === asset) total += num(leg.amount, 0);
    }
    return total;
  }
  return node.totalUsd ?? 0;
}

const COLUMN_OF = node => node.column ?? 'destinations';

// Step 5a: how many nodes are drawn, and which ones are grouped. Grouping is a
// display decision over the qualifying population, so an Other group can never
// contain a transfer the filters removed.
export function densityPlan(nodes, { mode = 'smart', metric = 'usd', capacity = 12 } = {}) {
  const wallet = nodes.find(node => node.direction === 'subject')?.id ?? '';
  const byColumn = new Map();
  for (const node of nodes) {
    if (node.id === wallet) continue;
    const column = COLUMN_OF(node);
    const list = byColumn.get(column) ?? [];
    list.push(node);
    byColumn.set(column, list);
  }
  const perColumn = mode === 'all'
    ? Infinity
    : mode === 'smart'
      ? Math.max(3, Math.round(capacity / Math.max(1, byColumn.size)))
      : Math.max(1, Number(mode) || 10);

  const shown = [];
  const groups = [];
  for (const [column, list] of byColumn) {
    const ordered = [...list].sort((a, b) => {
      const av = metric === 'usd' ? a.totalUsd ?? 0 : metric === 'transfers' ? a.count ?? 0 : a.transactionCount ?? 0;
      const bv = metric === 'usd' ? b.totalUsd ?? 0 : metric === 'transfers' ? b.count ?? 0 : b.transactionCount ?? 0;
      return bv - av || a.id.localeCompare(b.id);
    });
    const keep = ordered.slice(0, perColumn);
    shown.push(...keep);
    const rest = ordered.slice(perColumn);
    if (!rest.length) continue;
    groups.push({
      id: `other:${column}`,
      column,
      members: rest.map(node => node.id),
      wallets: rest.length,
      usd: rest.reduce((sum, node) => sum + (node.totalUsd ?? 0), 0),
      count: rest.reduce((sum, node) => sum + (node.count ?? 0), 0),
      transactions: rest.reduce((sum, node) => sum + (node.transactionCount ?? 0), 0),
      unpriced: rest.reduce((sum, node) => sum + (node.unpriced ?? 0), 0),
    });
  }
  const subject = nodes.find(node => node.id === wallet) ?? null;
  return { subject, shown, groups, grouped: groups.reduce((sum, group) => sum + group.wallets, 0) };
}

// ── geometry ───────────────────────────────────────────────
//
// One coordinate space for layout, drawing, camera transforms and hit testing.
const PAD = 34;
const LABEL_H = 13;
const CHAR_W = 6.05;

const approxWidth = text => Math.max(0, String(text ?? '').length) * CHAR_W;

const overlaps = (a, b) => !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);

const cubicAt = (p, t) => {
  const u = 1 - t;
  return {
    x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
    y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y,
  };
};

const COLUMN_LABELS = {
  sources: 'SOURCES',
  subject: 'SUBJECT',
  intermediate: 'INTERMEDIATE',
  destinations: 'DESTINATIONS',
};
const COLUMN_ORDER = ['sources', 'subject', 'intermediate', 'destinations'];

export function layout({ wallet, nodes, edges, plan, width, height, metric = 'usd', asset = '' }) {
  const w = Math.max(360, Math.round(width || 0));
  const h = Math.max(280, Math.round(height || 0));
  const drawn = new Map();

  const ranked = plan.shown.map(node => ({
    ...node,
    magnitude: sizeMetricOf(node, edges, metric, asset),
  }));
  const maxMagnitude = Math.max(1, ...ranked.map(node => node.magnitude));

  const columnsPresent = COLUMN_ORDER.filter(column => column === 'subject'
    || ranked.some(node => COLUMN_OF(node) === column)
    || (plan.groups ?? []).some(group => group.column === column));
  const columnX = new Map();
  const span = w - PAD * 2;
  columnsPresent.forEach((column, index) => {
    columnX.set(column, PAD + (columnsPresent.length === 1 ? span / 2 : (span * index) / (columnsPresent.length - 1)));
  });

  const placed = [];
  for (const column of columnsPresent) {
    const members = ranked.filter(node => COLUMN_OF(node) === column && node.id !== plan.subject?.id);
    if (plan.subject && column === 'subject') members.push({ ...plan.subject, magnitude: plan.subject.totalUsd ?? 0, subject: true });
    const group = (plan.groups ?? []).find(item => item.column === column);
    if (group) members.push({
      id: group.id, address: '', other: true, column, magnitude: group.usd,
      label: `Other (${group.wallets})`, usd: group.usd, count: group.count, wallets: group.wallets,
    });
    members.sort((a, b) => (b.subject ? 1 : 0) - (a.subject ? 1 : 0) || b.magnitude - a.magnitude || a.id.localeCompare(b.id));
    const usable = h - PAD * 2;
    // Rows are fitted to the space the container actually has, so a crowded
    // column never pushes a node past the canvas edge. The radius follows the
    // row spacing, so nodes cannot overlap however many are drawn.
    const step = members.length > 1 ? usable / (members.length - 1) : 0;
    const startY = members.length > 1 ? PAD + (usable - step * (members.length - 1)) / 2 : h / 2;
    members.forEach((node, index) => {
      const base = node.subject ? 17 : node.other ? 9 : 6 + 9 * Math.sqrt(node.magnitude / maxMagnitude);
      const radius = step ? Math.max(3.5, Math.min(base, step * 0.34)) : base;
      const point = {
        ...node,
        column,
        x: columnX.get(column),
        y: members.length > 1 ? startY + index * step : h / 2,
        r: radius,
      };
      drawn.set(node.id, point);
      placed.push(point);
    });
  }

  // Bidirectional pairs are drawn as two separate directional paths, offset so
  // neither hides the other, and each still starts at its own sender.
  const pairs = new Set(edges.map(edge => edge.id));
  const edgeOut = [];
  const maxUsd = Math.max(1, ...edges.map(edge => edge.usd || 0));
  for (const edge of edges) {
    const from = drawn.get(edge.source);
    const to = drawn.get(edge.target);
    if (!from || !to) continue;
    const reverse = pairs.has(`${edge.target}>${edge.source}`);
    const offset = reverse ? (edge.source < edge.target ? -9 : 9) : 0;
    const forward = to.x > from.x;
    const dx = Math.max(30, Math.abs(to.x - from.x) * 0.42);
    const points = forward
      ? [
        { x: from.x + from.r, y: from.y + offset },
        { x: from.x + from.r + dx, y: from.y + offset },
        { x: to.x - to.r - dx, y: to.y + offset },
        { x: to.x - to.r, y: to.y + offset },
      ]
      : [
        { x: from.x, y: from.y - from.r },
        { x: from.x - dx * 0.3, y: from.y - 70 - Math.abs(offset) },
        { x: to.x + dx * 0.3, y: to.y - 70 - Math.abs(offset) },
        { x: to.x, y: to.y - to.r },
      ];
    const path = `M${points[0].x},${points[0].y} C${points[1].x},${points[1].y} ${points[2].x},${points[2].y} ${points[3].x},${points[3].y}`;
    edgeOut.push({
      ...edge,
      from,
      to,
      points,
      path,
      // A documented nonlinear scale: a small flow stays visible beside a very
      // large one, and thickness is never a linear claim about the amount.
      width: 1.1 + 5.2 * (Math.log10(1 + (edge.usd || 0)) / Math.log10(1 + maxUsd)),
      color: edge.program ? '#475569'
        : edge.bridge ? '#9945ff'
          : edge.direction === 'in' ? '#14e8b5'
            : edge.direction === 'out' ? '#f05268'
              : edge.direction === 'context' ? '#94a3b8'
                : '#38bdf8',
      dashed: !edge.usd,
    });
  }

  // Labels: placed against every label and node already on the canvas. A label
  // that cannot be placed without covering another one is suppressed, never
  // drawn over it, and stays reachable through selection and the evidence list.
  const boxes = placed.map(node => ({
    x: node.x - node.r, y: node.y - node.r, w: node.r * 2, h: node.r * 2,
  }));
  const labelBoxes = [];
  const labels = [];
  const ordered = [...placed].sort((a, b) => (b.subject ? 1 : 0) - (a.subject ? 1 : 0) || b.magnitude - a.magnitude);
  for (const node of ordered) {
    const text = node.subject ? 'Subject' : node.label || `${node.id.slice(0, 4)}…${node.id.slice(-4)}`;
    const width_ = approxWidth(text);
    const candidates = [
      { x: node.x - width_ / 2, y: node.y + node.r + 4, anchor: 'middle' },
      { x: node.x - width_ / 2, y: node.y - node.r - 4 - LABEL_H, anchor: 'middle' },
      { x: node.x + node.r + 6, y: node.y - LABEL_H / 2, anchor: 'start' },
      { x: node.x - node.r - 6 - width_, y: node.y - LABEL_H / 2, anchor: 'end' },
    ];
    let chosen = null;
    for (const spot of candidates) {
      const box = { x: spot.x, y: spot.y, w: width_, h: LABEL_H };
      const inside = box.x >= 2 && box.y >= 2 && box.x + box.w <= w - 2 && box.y + box.h <= h - 2;
      if (!inside) continue;
      if (boxes.some(other => overlaps(box, other))) continue;
      if (labelBoxes.some(other => overlaps(box, other))) continue;
      chosen = { ...spot, box };
      break;
    }
    if (!chosen) {
      labels.push({ id: node.id, text, visible: false, x: node.x, y: node.y, anchor: 'middle' });
      continue;
    }
    labelBoxes.push(chosen.box);
    labels.push({ id: node.id, text, visible: true, x: chosen.x, y: chosen.y + LABEL_H - 2, anchor: chosen.anchor, box: chosen.box });
  }

  const columns = columnsPresent.map(column => ({
    id: column,
    label: COLUMN_LABELS[column],
    at: columnX.get(column),
    count: placed.filter(node => node.column === column).length,
  }));

  return { wallet, width: w, height: h, nodes: placed, edges: edgeOut, labels, columns, suppressed: labels.filter(label => !label.visible).length };
}

// One camera for layout, drawing, hit testing and export.
export const cameraTransform = camera => `translate(${camera.x},${camera.y}) scale(${camera.k})`;

export const screenToWorld = (camera, point, rect) => {
  if (!rect?.width || !rect?.height) return { x: 0, y: 0 };
  return {
    x: ((point.x - rect.left) * (rect.viewWidth ?? rect.width)) / rect.width / camera.k - camera.x / camera.k,
    y: ((point.y - rect.top) * (rect.viewHeight ?? rect.height)) / rect.height / camera.k - camera.y / camera.k,
  };
};

export const fitCamera = (layoutView, rect) => {
  if (!layoutView || !rect?.width || !rect?.height) return { k: 1, x: 0, y: 0 };
  const k = Math.min(rect.width / layoutView.width, rect.height / layoutView.height);
  return {
    k,
    x: (rect.width - layoutView.width * k) / 2,
    y: (rect.height - layoutView.height * k) / 2,
  };
};

export function hitTest(view, point, tolerance = 6) {
  if (!view) return null;
  let best = null;
  for (const node of view.nodes) {
    // A financial entity is a block, so it is hit as a block, not as a dot.
    if (node.block) {
      const box = node.block;
      if (point.x >= box.x - tolerance && point.x <= box.x + box.w + tolerance
        && point.y >= box.y - tolerance && point.y <= box.y + box.h + tolerance) {
        if (!best) best = { kind: 'node', id: node.id, node, score: 0 };
      }
      continue;
    }
    const distance = Math.hypot(node.x - point.x, node.y - point.y);
    if (distance <= node.r + tolerance) {
      const score = distance - node.r;
      if (!best || score < best.score) best = { kind: 'node', id: node.id, node, score };
    }
  }
  if (best) return best;
  for (const edge of view.edges) {
    const reach = Math.max(6, edge.width / 2 + 4) + tolerance;
    for (let step = 0; step <= 24; step += 1) {
      const at = cubicAt(edge.points, step / 24);
      const distance = Math.hypot(at.x - point.x, at.y - point.y);
      if (distance <= reach && (!best || distance < best.score)) {
        best = { kind: 'edge', id: edge.id, edge, score: distance };
      }
    }
  }
  return best;
}

// ── playback ───────────────────────────────────────────────
//
// Replay is reconstructed from individual timestamped legs. An aggregated
// connection is never credited at its first timestamp: at any moment only the
// legs that had already happened are counted.
export function playbackAt(edges, cursor, { wallet } = {}) {
  const byEdge = new Map();
  const byNode = new Map();
  let usd = 0;
  let count = 0;
  let untimed = 0;
  const touch = id => {
    if (!byNode.has(id)) byNode.set(id, { id, inUsd: 0, outUsd: 0, count: 0 });
    return byNode.get(id);
  };
  if (wallet) touch(wallet);

  for (const edge of edges ?? []) {
    let edgeUsd = 0;
    let edgeCount = 0;
    for (const event of edge.events) {
      if (!event.time) {
        // A leg with no time cannot be placed on a timeline. It is disclosed and
        // never guessed into a reconstruction, but the full view still holds it.
        untimed += 1;
        if (cursor != null) continue;
      } else if (cursor != null && event.time > cursor) continue;
      edgeCount += 1;
      if (event.priced) edgeUsd += event.usd ?? 0;
      if (event.priced) {
        usd += event.usd ?? 0;
        const from = touch(event.from);
        const to = touch(event.to);
        from.outUsd += event.usd ?? 0;
        to.inUsd += event.usd ?? 0;
      }
      touch(event.from).count += 1;
      touch(event.to).count += 1;
    }
    if (edgeCount) byEdge.set(edge.id, { usd: edgeUsd, count: edgeCount });
    count += edgeCount;
  }
  return {
    cursor,
    usd,
    count,
    untimed,
    byEdge,
    byNode,
    active: [...byEdge.keys()],
  };
}

// Every moment that carries at least one timed leg, in order. Steps land on
// movements instead of on empty stretches of time.
export function playbackStops(edges) {
  const times = new Set();
  let untimed = 0;
  for (const edge of edges ?? []) {
    for (const event of edge.events) {
      if (event.time) times.add(event.time);
      else untimed += 1;
    }
  }
  const stops = [...times].sort((a, b) => a - b);
  return { stops, untimed };
}

// The visible population, stated in one line. Every figure counts the same
// filtered legs once: a leg in a multi-hop route is one leg, not one per hop.
// Pricing availability is read from the eligible legs themselves, never from a
// caller that might forget to pass it: a population with priced legs is not
// "entirely unpriced" because an argument was omitted.
export function pricingState(legs) {
  const priced = (legs ?? []).filter(leg => leg.priced).length;
  const total = (legs ?? []).length;
  if (!total) return 'empty';
  if (!priced) return 'unpriced';
  if (priced < total) return 'partial';
  return 'priced';
}

export function populationSummary(legs, { edges, nodes, plan, excluded, priced, eligible, self = 0 } = {}) {
  const wallet = plan?.subject?.id ?? '';
  const pricedLegs = legs.filter(leg => leg.priced);
  const usd = pricedLegs.reduce((sum, leg) => sum + (leg.usd ?? 0), 0);
  const assets = new Set(legs.map(leg => leg.mint).filter(Boolean));

  // Three different populations, named separately: the subject, the wallets it
  // exchanged with directly, and the accounts that only appear as context. The
  // wallet counters describe the whole eligible population, so a display scope
  // never changes who the investigation is about.
  const direct = new Set();
  const context = new Set();
  const programs = new Set();
  for (const leg of eligible ?? legs) {
    if (!leg.from || !leg.to) continue;
    const touches = leg.from === wallet || leg.to === wallet;
    const other = leg.from === wallet ? leg.to : leg.to === wallet ? leg.from : null;
    if (touches && other) direct.add(other);
    else {
      if (leg.from !== wallet) context.add(leg.from);
      if (leg.to !== wallet) context.add(leg.to);
    }
    if (leg.program) {
      if (leg.from !== wallet) programs.add(leg.from);
      if (leg.to !== wallet) programs.add(leg.to);
    }
  }
  const contextOnly = [...context].filter(id => !direct.has(id));
  const unique = new Set([...direct, ...contextOnly]);

  return {
    // Unique canonical wallets, counted once each, apart from the visual
    // instances the map draws.
    uniqueWallets: unique.size,
    directWallets: direct.size,
    contextWallets: contextOnly.length,
    legs: legs.length,
    pricedLegs: pricedLegs.length,
    unpricedLegs: legs.length - pricedLegs.length,
    wallets: nodes?.length ?? 0,
    edges: edges?.length ?? 0,
    subject: wallet ? 1 : 0,
    direct: direct.size,
    context: contextOnly.length,
    programs: programs.size,
    shown: plan?.shown?.length ?? 0,
    grouped: plan?.grouped ?? 0,
    otherNodes: plan?.groups?.length ?? 0,
    filteredOut: excluded?.count ?? 0,
    filteredOutUsd: excluded?.usd ?? 0,
    selfTransfers: self,
    usd,
    assets: assets.size,
    from: legs.reduce((min, leg) => (leg.time && (!min || leg.time < min) ? leg.time : min), 0),
    to: legs.reduce((max, leg) => (leg.time > max ? leg.time : max), 0),
    pricing: pricingState(legs),
    priced: priced ?? pricedLegs.length > 0,
    unpriced: pricedLegs.length === 0,
    partial: pricedLegs.length > 0 && pricedLegs.length < legs.length,
  };
}

// One call for the whole chain, so every surface in the explorer reads the same
// model. Nothing here fetches, prices or persists anything.
export function buildExplorerModel({ legs, wallet, labels, filters, density, metric, width, height, asset, promote = [], basisLabel = '' }) {
  const normalized = normalizeLegs(legs, wallet);
  const filtered = filterPopulation(normalized, filters, wallet, labels);
  const graph = aggregate(filtered.legs, wallet);
  // The direct scope draws only movements with a real subject endpoint. The
  // context legs stay in the investigation, counted and disclosed, and the
  // expanded scope draws them.
  // An explicit direct scope draws only subject movements; anything else keeps
  // the whole eligible population, so a caller that omits the scope sees all of it.
  const scope = filters?.scope === 'direct' ? 'direct' : 'context';
  // A movement from the subject to itself is activity, not a relationship: it
  // creates no edge, no counterparty and no received or sent value. It stays in
  // the investigation, counted and disclosed beside the population.
  const selfLegs = filtered.legs.filter(leg => leg.direction === 'self');
  const movement = filtered.legs.filter(leg => leg.direction !== 'self');
  const scoped = scope === 'direct'
    ? movement.filter(leg => leg.from === wallet || leg.to === wallet)
    : movement;
  const drawEdges = scope === 'direct'
    ? graph.edges.filter(edge => edge.source === wallet || edge.target === wallet)
    : graph.edges;
  const capacity = Math.max(6, Math.round(((height || 420) - 68) / 62));
  const base = densityPlan(graph.nodes, { mode: density, metric, capacity });
  // A wallet promoted out of an Other group is drawn, and its group keeps the
  // rest of its members. Promotion is a display state: the investigation, the
  // summary and the filters are untouched.
  const promoted = new Set(promote);
  const plan = promoted.size
    ? (() => {
      const shown = [...base.shown, ...graph.nodes.filter(node => promoted.has(node.id))];
      const groups = base.groups
        .map(group => ({ ...group, members: group.members.filter(id => !promoted.has(id)) }))
        .filter(group => group.members.length > 0)
        .map(group => ({ ...group, wallets: group.members.length }));
      return { ...base, shown, groups, grouped: groups.reduce((sum, group) => sum + group.wallets, 0) };
    })()
    : base;
  const ranked = rankPaths(drawEdges, { wallet });
  // The drawn map projects every eligible edge onto its visual representative,
  // so a grouped wallet's value is drawn as an Other ribbon instead of dropped.
  const view = layoutFlow({
    wallet, nodes: graph.nodes, edges: drawEdges, plan, labels, width, height, metric, asset, basisLabel,
  });
  const playback = playbackStops(drawEdges);
  return {
    wallet,
    legs: scoped,
    scope,
    contextHidden: movement.length - scoped.length,
    selfTransfers: selfLegs.length,
    allLegs: normalized,
    excluded: filtered.excluded,
    mode: filtered.mode,
    nodes: graph.nodes,
    edges: graph.edges,
    plan,
    paths: ranked.paths,
    pathAnalysis: { visited: ranked.visited, truncated: ranked.truncated },
    view,
    stops: playback.stops,
    untimed: playback.untimed,
    summary: populationSummary(scoped, {
      edges: drawEdges, nodes: graph.nodes, plan, excluded: filtered.excluded,
      priced: scoped.some(leg => leg.priced), eligible: movement, self: selfLegs.length,
    }),
  };
}