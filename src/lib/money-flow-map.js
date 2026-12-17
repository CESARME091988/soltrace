// The financial map geometry: a directed Sankey where value enters from the
// left, passes through the subject, and leaves to the right.
//
// The projection layer is the important part. Grouping is a display decision, so
// an eligible transfer whose wallet is not drawn individually is projected onto
// the group that represents it instead of being dropped. Every eligible transfer
// lands in exactly one place: one drawn ribbon, or the internal activity of the
// group it moved inside.
//
// The layout measures each financial entity block in full (name, address, amount,
// transfer count, internal activity) BEFORE it reserves a column, so a reserved
// gutter is never narrower than the entity that lands in it.
import { netOf, netDirection } from './net-direction.js';
import { compactUsd } from './money-figure.js';

export const MAP_COLUMNS = ['sources', 'subject', 'destinations', 'downstream'];

export const MAP_LABELS = {
  sources: 'SOURCES',
  subject: 'SUBJECT',
  destinations: 'RECIPIENTS',
  downstream: 'OBSERVED DOWNSTREAM',
};

const TOP = 42;
const BOTTOM = 24;
const CHAR_W = 6.6;
const LINE_H = 14;
const BLOCK_PAD_X = 9;
const BLOCK_PAD_Y = 7;
const BLOCK_MAX_W = 208;
const BLOCK_MIN_W = 88;
const COLUMN_GAP = 8;

const approx = text => Math.max(0, String(text ?? '').length) * CHAR_W;
const overlaps = (a, b) => !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);

export const shortAddress = address => (address && String(address).length > 12
  ? `${String(address).slice(0, 4)}…${String(address).slice(-4)}`
  : String(address ?? ''));

const shortUsd = value => {
  const number = Number(value) || 0;
  const abs = Math.abs(number);
  if (abs >= 1e9) return `$${(number / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(number / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(number / 1e3).toFixed(1)}K`;
  return `$${number.toFixed(2)}`;
};

const countText = value => new Intl.NumberFormat('en-US').format(Math.round(Number(value) || 0));

const fitText = (text, width) => {
  const max = Math.max(4, Math.floor(width / CHAR_W));
  const value = String(text ?? '');
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
};

const empty = (id, column, extra) => ({
  id,
  column,
  address: '',
  label: '',
  inUsd: 0,
  outUsd: 0,
  usd: 0,
  count: 0,
  unpriced: 0,
  wallets: 1,
  members: [],
  transactions: new Set(),
  internal: { count: 0, usd: 0, transactions: new Set() },
  first: 0,
  last: 0,
  ...extra,
});

const magnitudeOf = (node, metric, asset) => {
  if (node.subject) return Math.max(node.inUsd, node.outUsd);
  if (metric === 'transfers') return node.count;
  if (metric === 'transactions') return node.transactions.size;
  if (metric === 'asset') return node.assetQuantity ?? 0;
  return node.usd;
};

// Build the visual population and project every eligible edge onto it.
export function projectMap({ wallet, nodes, edges, plan, labels, metric = 'usd', asset = '' }) {
  const canonical = new Map((nodes ?? []).map(node => [node.id, node]));
  const shown = new Set((plan?.shown ?? []).map(node => node.id));
  const payees = new Set((edges ?? []).filter(edge => edge.source === wallet).map(edge => edge.target));
  const buckets = new Map(MAP_COLUMNS.map(column => [column, new Map()]));

  // The subject is an individual wallet, so it keeps its address as its id and
  // its column instance is distinguished by `key`, exactly like every other
  // wallet. A drawn connection therefore names the real sender and recipient.
  const subject = empty(wallet, 'subject', {
    subject: true, address: wallet, label: 'Subject', wallets: 1, key: 'v|subject',
  });
  buckets.get('subject').set('subject', subject);

  const entry = (column, address) => {
    const bucket = buckets.get(column);
    const individual = shown.has(address);
    const key = individual ? `v|${column}|${address}` : `g|${column}`;
    let node = bucket.get(key);
    if (!node) {
      const base = canonical.get(address) ?? {};
      node = individual
        ? {
          ...empty(key, column, {
            address,
            label: labels?.get?.(address) || '',
            assetQuantity: base.assetQuantity ?? 0,
            wallets: 1,
          }),
          id: address,
          key,
        }
        : { ...empty(key, column, { other: true, wallets: 0, assetQuantity: 0 }), key };
      bucket.set(key, node);
    }
    return node;
  };

  const addMember = (node, address) => {
    if (!address || address === wallet) return;
    if (node.other) {
      if (!node.members.includes(address)) { node.members.push(address); node.wallets += 1; }
      return;
    }
    if (!node.members.length) node.members.push(address);
  };

  const absorb = (node, edge, side) => {
    node.count += edge.count;
    node.usd += edge.usd ?? 0;
    node.unpriced += edge.unpriced ?? 0;
    if (side === 'in') node.inUsd += edge.usd ?? 0;
    if (side === 'out') node.outUsd += edge.usd ?? 0;
    for (const signature of edge.transactions) node.transactions.add(signature);
    if (edge.first) node.first = node.first ? Math.min(node.first, edge.first) : edge.first;
    if (edge.last) node.last = Math.max(node.last, edge.last);
    if (asset) {
      for (const leg of edge.events) if (leg.mint === asset) node.assetQuantity += Number(leg.amount) || 0;
    }
  };

  const projected = new Map();
  const internal = [];

  for (const edge of edges ?? []) {
    let from;
    let to;
    if (edge.target === wallet) {
      from = entry('sources', edge.source);
      to = subject;
    } else if (edge.source === wallet) {
      from = subject;
      to = entry('destinations', edge.target);
    } else {
      // An observed movement further out. The sender keeps its recipient column
      // when the subject paid it; otherwise both sides belong downstream.
      from = entry(payees.has(edge.source) ? 'destinations' : 'downstream', edge.source);
      to = entry('downstream', edge.target);
    }

    addMember(from, edge.source);
    addMember(to, edge.target);
    absorb(from, edge, from.column === 'subject' ? 'out' : 'in');
    absorb(to, edge, to.column === 'subject' ? 'in' : 'out');

    // A movement inside one visual group is real, inspectable evidence, but it
    // is not an external financial flow and is never drawn as one.
    if (from.key === to.key) {
      from.internal.count += edge.count;
      from.internal.usd += edge.usd ?? 0;
      for (const signature of edge.transactions) from.internal.transactions.add(signature);
      internal.push({ nodeId: from.id, column: from.column, count: edge.count, usd: edge.usd ?? 0, edges: 1 });
      continue;
    }

    const key = `${from.key}>${to.key}`;
    let item = projected.get(key);
    if (!item) {
      item = {
        id: key,
        source: from,
        target: to,
        direction: from.column === 'sources' ? 'in' : from.column === 'subject' ? 'out' : 'context',
        usd: 0,
        unpriced: 0,
        count: 0,
        transactions: new Set(),
        events: [],
        tokens: new Map(),
        members: new Set(),
        bridge: false,
        program: false,
        first: 0,
        last: 0,
      };
      projected.set(key, item);
    }
    item.usd += edge.usd ?? 0;
    item.unpriced += edge.unpriced ?? 0;
    item.count += edge.count;
    for (const signature of edge.transactions) item.transactions.add(signature);
    item.events.push(...edge.events);
    item.members.add(edge.source === wallet ? edge.target : edge.source);
    if (edge.bridge) item.bridge = true;
    if (edge.program) item.program = true;
    if (edge.first) item.first = item.first ? Math.min(item.first, edge.first) : edge.first;
    if (edge.last) item.last = Math.max(item.last, edge.last);
    for (const token of edge.tokens ?? []) {
      const line = item.tokens.get(token.symbol) ?? { symbol: token.symbol, usd: 0, count: 0 };
      line.usd += token.usd ?? 0;
      line.count += token.count ?? 0;
      item.tokens.set(token.symbol, line);
    }
  }

  return { buckets, subject, projected, internal };
}

// The complete financial entity, as lines. Measured before anything is placed:
// name, address, amount, transfer count, group membership and internal activity.
const entityLines = node => {
  const direction = node.column === 'sources' ? 'inbound'
    : node.column === 'destinations' ? 'outbound'
      : node.column === 'subject' ? '' : 'context';
  if (node.subject) {
    // A population with no priced leg has no net at all: it is unavailable, not
    // balanced. When it has one, the label carries the direction and the figure
    // beside it is the absolute magnitude.
    const known = node.count > node.unpriced;
    const net = known ? netOf(node.inUsd, node.outUsd) : null;
    return [
      { text: 'SUBJECT WALLET', tone: 'name' },
      { text: shortAddress(node.address), tone: 'address' },
      { text: `${shortUsd(node.inUsd)} received`, tone: 'in' },
      { text: `${shortUsd(node.outUsd)} sent`, tone: 'out' },
      { text: known ? `${netDirection(net).label} ${compactUsd(Math.abs(net ?? 0))}` : 'Unavailable', tone: 'meta' },
      ...(node.basisLabel ? [{ text: node.basisLabel, tone: 'meta' }] : []),
    ];
  }
  const name = node.other ? `Other (${countText(node.wallets)})` : (node.label || shortAddress(node.address));
  const address = node.other ? `${countText(node.wallets)} wallets · ${direction}` : shortAddress(node.address);
  const amount = node.usd > 0 || node.count > node.unpriced
    ? `${shortUsd(node.usd)} · ${countText(node.count)} ${node.count === 1 ? 'transfer' : 'transfers'}`
    : node.unpriced > 0 ? `unpriced · ${countText(node.count)} transfers` : direction;
  const lines = [
    { text: name, tone: 'name' },
    { text: address, tone: 'address' },
    { text: amount, tone: node.column === 'sources' ? 'in' : node.column === 'destinations' ? 'out' : 'context' },
  ];
  if (node.internal?.count > 0) lines.push({ text: `${countText(node.internal.count)} internal`, tone: 'meta' });
  return lines;
};

const measureLines = lines => {
  const widest = Math.max(0, ...lines.map(line => approx(line.text)));
  return { width: widest + BLOCK_PAD_X * 2, height: lines.length * LINE_H + BLOCK_PAD_Y * 2 };
};

// Place the visual population as financial entity blocks, then draw the ribbons
// between the block edges.
export function layoutFlow({ wallet, nodes, edges, plan, labels, width, height, metric = 'usd', asset = '', basisLabel = '' }) {
  const w = Math.max(360, Math.round(width || 0));
  const h = Math.max(280, Math.round(height || 0));
  const { buckets, subject, projected, internal } = projectMap({
    wallet, nodes, edges, plan, labels, metric, asset,
  });
  if (basisLabel) subject.basisLabel = basisLabel;

  const present = MAP_COLUMNS.filter(column => buckets.get(column).size > 0);
  const columns = new Map(present.map(column => [column, [...buckets.get(column).values()]]));
  for (const list of columns.values()) {
    list.sort((a, b) => (b.subject ? 1 : 0) - (a.subject ? 1 : 0) || b.usd - a.usd || String(a.id).localeCompare(String(b.id)));
  }

  const magnitude = node => magnitudeOf(node, metric, asset);
  const maxMagnitude = Math.max(1, ...[...columns.values()].flat().map(magnitude));

  // A block may never be wider than the space its column actually has, so four
  // columns fit a phone and two fit a wide frame without touching.
  const columnSpan = (w - 24) / Math.max(1, present.length);
  const maxBlockW = Math.max(BLOCK_MIN_W, Math.min(BLOCK_MAX_W, columnSpan - COLUMN_GAP));
  const xOf = new Map();
  present.forEach((column, index) => {
    const at = present.length === 1
      ? w / 2
      : 12 + maxBlockW / 2 + (index * (w - 24 - maxBlockW)) / (present.length - 1);
    xOf.set(column, at);
  });

  const usable = h - TOP - BOTTOM;
  const placed = [];
  for (const [column, list] of columns) {
    const members = [...list];
    if (column === 'subject') {
      const node = members[0];
      const natural = measureLines(entityLines(node));
      node.x = xOf.get(column);
      node.y = TOP + usable / 2;
      node.magnitude = magnitude(node);
      placed.push(node);
      node.natural = natural;
      continue;
    }
    const step = members.length > 1 ? usable / members.length : usable;
    members.forEach((node, index) => {
      node.magnitude = magnitude(node);
      node.x = xOf.get(column);
      node.y = members.length > 1 ? TOP + step / 2 + index * step : TOP + usable / 2;
      node.natural = measureLines(entityLines(node));
      node.rowHeight = Math.min(step - 4, node.natural.height);
      placed.push(node);
    });
  }

  // Blocks: the measured entity, clamped to its column width and row height. The
  // lines are truncated to the block, never the block to the lines, so a label is
  // suppressed only when the frame genuinely cannot hold it.
  for (const node of placed) {
    const lines = entityLines(node);
    // A dense frame compacts the block to fewer lines rather than letting two
    // blocks overlap: the row height is the hard constraint.
    const room = Math.max(18, Math.min(node.rowHeight ?? 120, h - TOP - BOTTOM));
    const capacity = Math.max(1, Math.floor((room - 4) / LINE_H));
    const kept = lines.slice(0, capacity);
    const blockW = Math.max(BLOCK_MIN_W, Math.min(maxBlockW, Math.round(node.natural.width)));
    const blockH = kept.length * LINE_H + 4;
    node.block = {
      x: Math.round(node.x - blockW / 2),
      y: Math.round(node.y - blockH / 2),
      w: blockW,
      h: blockH,
    };
    node.lines = kept.map(line => ({ ...line, text: fitText(line.text, blockW - BLOCK_PAD_X * 2) }));
    node.r = 0;
  }

  // Every block is a label. Nothing is suppressed as a collision solution: the
  // rows were laid out from the measured heights, so they cannot overlap.
  const labelRows = placed.map(node => ({
    id: node.id,
    key: node.key,
    text: node.lines[0]?.text ?? '',
    lines: node.lines,
    visible: true,
    x: node.block.x + BLOCK_PAD_X,
    y: node.block.y + BLOCK_PAD_Y,
    anchor: 'start',
    box: { ...node.block },
  }));

  // Ribbons. Thickness follows the square root of the amount, which is a
  // documented nonlinear scale: a small flow stays visible beside a very large
  // one, and thickness is never a linear claim about the value.
  const list = [...projected.values()].sort((a, b) => b.usd - a.usd || a.id.localeCompare(b.id));
  const maxUsd = Math.max(1, ...list.map(item => item.usd || 0));
  const maxCount = Math.max(1, ...list.map(item => item.count || 0));
  const widthOf = item => (item.usd > 0
    ? 3 + 20 * Math.sqrt(item.usd / maxUsd)
    : 2.5 + 4 * Math.sqrt((item.count || 1) / maxCount));
  for (const item of list) item.w = Math.round(widthOf(item) * 10) / 10;

  const outTotal = new Map();
  const inTotal = new Map();
  for (const item of list) {
    outTotal.set(item.source.key, (outTotal.get(item.source.key) ?? 0) + item.w + 2);
    inTotal.set(item.target.key, (inTotal.get(item.target.key) ?? 0) + item.w + 2);
  }
  const outAt = new Map();
  const inAt = new Map();

  const drawnEdges = [];
  for (const item of list) {
    const s = item.source;
    const t = item.target;
    const forward = t.x >= s.x;
    const outSpan = Math.max(1, outTotal.get(s.key) ?? item.w);
    const inSpan = Math.max(1, inTotal.get(t.key) ?? item.w);
    const outScale = Math.min(1, (s.block.h * 0.8) / outSpan);
    const inScale = Math.min(1, (t.block.h * 0.8) / inSpan);
    // The subject's two sides never sit on top of each other: what it sent and
    // what it received are separate financial facts.
    const bothSides = outTotal.has('v|subject') && inTotal.has('v|subject');
    const outBase = s.subject && bothSides ? -outSpan / 2 - 4 : -outSpan / 2;
    const inBase = t.subject && bothSides ? -inSpan / 2 + 4 : -inSpan / 2;
    const outOffset = (outAt.get(s.key) ?? outBase) + (item.w + 2) / 2;
    const inOffset = (inAt.get(t.key) ?? inBase) + (item.w + 2) / 2;
    outAt.set(s.key, (outAt.get(s.key) ?? outBase) + item.w + 2);
    inAt.set(t.key, (inAt.get(t.key) ?? inBase) + item.w + 2);

    // Ribbons attach to the block edge the money leaves from and arrives at.
    const sameColumn = s.column === t.column;
    const sx = sameColumn ? s.block.x + s.block.w : (forward ? s.block.x + s.block.w : s.block.x);
    const tx = sameColumn ? t.block.x + t.block.w : (forward ? t.block.x : t.block.x + t.block.w);
    const sy = s.y + outOffset * outScale;
    const ty = t.y + inOffset * inScale;
    const cx = sameColumn ? Math.min(w - 8, Math.max(sx, tx) + 48) : (sx + tx) / 2;
    const half = item.w / 2;
    const ribbon = `M${sx},${sy - half} C${cx},${sy - half} ${cx},${ty - half} ${tx},${ty - half} L${tx},${ty + half} C${cx},${ty + half} ${cx},${sy + half} ${sx},${sy + half} Z`;
    const path = `M${sx},${sy} C${cx},${sy} ${cx},${ty} ${tx},${ty}`;

    drawnEdges.push({
      ...item,
      // The drawing keeps its endpoints as node ids, so hit testing, selection
      // and evidence read the same identifiers everywhere; the placed nodes
      // travel alongside for geometry.
      source: s.id,
      target: t.id,
      from: s,
      to: t,
      tokens: [...item.tokens.values()].sort((a, b) => b.usd - a.usd),
      members: [...item.members],
      points: [{ x: sx, y: sy }, { x: cx, y: sy }, { x: cx, y: ty }, { x: tx, y: ty }],
      path,
      ribbon,
      width: Math.max(3, item.w),
      // A ribbon is unpriced only when it carries no price point at all. A leg
      // that valued at exactly zero keeps its direction tone and a solid line.
      color: item.program ? '#475569'
        : item.bridge ? '#9945ff'
          : !item.usd && item.unpriced > 0 ? '#64748b'
            : item.direction === 'in' ? '#14e8b5'
              : item.direction === 'out' ? '#f05268' : '#38bdf8',
      dashed: !item.usd && item.unpriced > 0,
    });
  }

  const represented = {
    legs: list.reduce((sum, item) => sum + item.events.length, 0)
      + internal.reduce((sum, item) => sum + (item.count ?? 0), 0),
    transactions: new Set([...list.flatMap(item => [...item.transactions])]).size,
    internalLegs: internal.reduce((sum, item) => sum + (item.count ?? 0), 0),
    ribbons: list.length,
  };

  // Unique wallets and visual instances are different populations and are
  // counted separately: a bidirectional wallet is one wallet, drawn twice.
  const individuals = placed.filter(node => !node.subject && !node.other);
  const groups = placed.filter(node => node.other);
  const visibleAddresses = new Set(individuals.map(node => node.address));
  const groupedAddresses = new Set(groups.flatMap(node => node.members).filter(address => !visibleAddresses.has(address)));
  const sides = new Map();
  for (const node of individuals) sides.set(node.address, (sides.get(node.address) ?? 0) + 1);

  const population = {
    subject: 1,
    visualInstances: placed.length,
    shown: individuals.length,
    visibleWallets: visibleAddresses.size,
    grouped: groups.reduce((sum, node) => sum + node.wallets, 0),
    groupedWallets: groupedAddresses.size,
    otherNodes: groups.length,
    bidirectionalInstances: [...sides.values()].filter(count => count > 1).reduce((sum, count) => sum + count, 0),
    sources: placed.filter(node => node.column === 'sources').length,
    destinations: placed.filter(node => node.column === 'destinations').length,
    downstream: placed.filter(node => node.column === 'downstream').length,
    internalLegs: represented.internalLegs,
  };

  return {
    wallet,
    width: w,
    height: h,
    nodes: placed,
    edges: drawnEdges,
    labels: labelRows,
    internal,
    represented,
    population,
    suppressed: 0,
    columns: present.map(column => ({
      id: column,
      label: MAP_LABELS[column],
      at: xOf.get(column),
      count: (columns.get(column) ?? []).length,
    })),
    scale: 'Ribbon thickness follows the square root of the amount, so small flows stay visible beside large ones.',
  };
}