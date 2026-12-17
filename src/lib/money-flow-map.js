// The financial map geometry: a directed Sankey where value enters from the
// left, passes through the subject, and leaves to the right.
//
// The projection layer is the important part. Grouping is a display decision, so
// an eligible transfer whose wallet is not drawn individually is projected onto
// the group that represents it instead of being dropped. Every eligible transfer
// lands in exactly one place: one drawn ribbon, or the internal activity of the
// group it moved inside. The count of represented transfer identities therefore
// reconciles to the eligible population, and no value disappears because a
// wallet was folded into Other.

export const MAP_COLUMNS = ['sources', 'subject', 'destinations', 'downstream'];

export const MAP_LABELS = {
  sources: 'SOURCES',
  subject: 'SUBJECT',
  destinations: 'RECIPIENTS',
  downstream: 'OBSERVED DOWNSTREAM',
};

const TOP = 50;
const BOTTOM = 30;
const LABEL_H = 17;
const CHAR_W = 6.6;
const GUTTER_MIN = 104;
const GUTTER_MAX = 236;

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
      // An individual wallet keeps its address as its id, so selection, focus and
      // evidence read the same identifier everywhere. Its column instance is
      // distinguished by `key`, which is what a bidirectional alias needs.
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

// Place the visual population, then draw it as ribbons.
export function layoutFlow({ wallet, nodes, edges, plan, labels, width, height, metric = 'usd', asset = '' }) {
  const w = Math.max(360, Math.round(width || 0));
  const h = Math.max(280, Math.round(height || 0));
  const { buckets, subject, projected, internal } = projectMap({
    wallet, nodes, edges, plan, labels, metric, asset,
  });

  const present = MAP_COLUMNS.filter(column => buckets.get(column).size > 0);
  const columns = new Map(present.map(column => [column, [...buckets.get(column).values()]]));
  for (const list of columns.values()) {
    list.sort((a, b) => (b.subject ? 1 : 0) - (a.subject ? 1 : 0) || b.usd - a.usd || String(a.id).localeCompare(String(b.id)));
  }

  const magnitude = node => magnitudeOf(node, metric, asset);
  const maxMagnitude = Math.max(1, ...[...columns.values()].flat().map(magnitude));

  const labelOf = node => (node.subject ? 'Subject'
    : node.other ? `Other (${countText(node.wallets)})`
      : node.label || shortAddress(node.address));
  const widest = column => Math.max(0, ...(columns.get(column) ?? []).map(node => approx(labelOf(node))));
  const leftPad = Math.max(GUTTER_MIN, Math.min(GUTTER_MAX, (columns.has('sources') ? widest('sources') : 0) + 28));
  const rightPad = Math.max(GUTTER_MIN, Math.min(GUTTER_MAX, Math.max(
    columns.has('downstream') ? widest('downstream') : 0,
    columns.has('destinations') ? widest('destinations') : 0,
  ) + 28));
  const span = Math.max(90, w - leftPad - rightPad);
  const xOf = new Map();
  present.forEach((column, index) => {
    xOf.set(column, leftPad + (present.length === 1 ? span / 2 : (span * index) / (present.length - 1)));
  });

  const usable = h - TOP - BOTTOM;
  const placed = [];
  for (const [column, list] of columns) {
    const members = [...list];
    if (column === 'subject') {
      const node = members[0];
      node.x = xOf.get(column);
      node.y = TOP + usable / 2;
      node.r = 26;
      node.magnitude = magnitude(node);
      placed.push(node);
      continue;
    }
    const step = members.length > 1 ? usable / members.length : 0;
    members.forEach((node, index) => {
      const base = node.other ? 9 : 5 + 11 * Math.sqrt(magnitude(node) / maxMagnitude);
      const radius = step ? Math.max(4, Math.min(base, step * 0.3)) : base;
      node.magnitude = magnitude(node);
      node.x = xOf.get(column);
      node.y = members.length > 1 ? TOP + step / 2 + index * step : TOP + usable / 2;
      node.r = radius;
      placed.push(node);
    });
  }

  // Labels: measured, placed outside the node footprint, and never outside the
  // measured frame. A label that cannot be placed is suppressed and stays
  // reachable through selection, not drawn over its neighbour.
  const nodeBoxes = placed.map(node => ({
    x: node.x - node.r, y: node.y - node.r, w: node.r * 2, h: node.r * 2,
  }));
  const labelBoxes = [];
  const labelRows = [];
  const ordered = [...placed].sort((a, b) => (b.subject ? 1 : 0) - (a.subject ? 1 : 0) || b.magnitude - a.magnitude);
  for (const node of ordered) {
    const text = labelOf(node);
    // An aggregate node states what it is worth, how many wallets it stands for
    // and which way the money moved, so a group is never an anonymous dot.
    const flowWay = node.column === 'sources' ? 'in' : node.column === 'destinations' ? 'out' : 'both ways';
    const value = node.subject
      ? `${shortUsd(node.inUsd)} in · ${shortUsd(node.outUsd)} out`
      : node.other
        ? `${shortUsd(node.usd)} · ${countText(node.wallets)} wallets · ${flowWay}`
        : node.usd > 0 || node.count > node.unpriced
          // A priced leg that valued at zero is a known zero, printed as $0.00,
          // never described as unpriced because the number is falsy.
          ? `${shortUsd(node.usd)} · ${countText(node.count)} ${node.count === 1 ? 'transfer' : 'transfers'}`
          : node.unpriced > 0 ? `unpriced · ${countText(node.count)} transfers` : '';
    const suffix = node.internal?.count > 0
      ? ` · ${countText(node.internal.count)} internal`
      : '';
    const width_ = Math.max(approx(text), approx(value) + approx(suffix));
    const height_ = value ? LABEL_H + 13 : LABEL_H;
    const candidates = node.column === 'sources'
      ? [{ x: node.x - node.r - 10 - width_, y: node.y - height_ / 2, anchor: 'end' }]
      : node.column === 'subject'
        ? [{ x: node.x - width_ / 2, y: node.y + node.r + 12, anchor: 'middle' }]
        : [
          { x: node.x + node.r + 10, y: node.y - height_ / 2, anchor: 'start' },
          { x: node.x - node.r - 10 - width_, y: node.y - height_ / 2, anchor: 'end' },
        ];
    let chosen = null;
    for (const spot of candidates) {
      const box = { x: spot.x, y: spot.y, w: width_, h: height_ };
      if (box.x < 6 || box.y < TOP - 6 || box.x + box.w > w - 6 || box.y + box.h > h - 6) continue;
      if (nodeBoxes.some(other => overlaps(box, other))) continue;
      if (labelBoxes.some(other => overlaps(box, other))) continue;
      chosen = { ...spot, box };
      break;
    }
    if (!chosen) {
      labelRows.push({ id: node.id, text, value, visible: false, x: node.x, y: node.y, anchor: 'middle' });
      continue;
    }
    labelBoxes.push(chosen.box);
    labelRows.push({
      id: node.id,
      text,
      value: `${value}${suffix}`,
      visible: true,
      x: chosen.anchor === 'end' ? chosen.x + width_ : chosen.x,
      y: chosen.y + 12,
      anchor: chosen.anchor,
      box: chosen.box,
    });
  }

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
    // Stack spans are keyed by column instance, not by wallet, so a
    // bidirectional counterparty stacks its two sides independently.
    const outSpan = Math.max(1, outTotal.get(s.key) ?? item.w);
    const inSpan = Math.max(1, inTotal.get(t.key) ?? item.w);
    const outScale = Math.min(1, (s.r * 1.75) / outSpan);
    const inScale = Math.min(1, (t.r * 1.75) / inSpan);
    // The subject's two sides never sit on top of each other: what it sent and
    // what it received are separate financial facts.
    const bothSides = outTotal.has('v|subject') && inTotal.has('v|subject');
    const outBase = s.subject && bothSides ? -outSpan / 2 - 4 : -outSpan / 2;
    const inBase = t.subject && bothSides ? -inSpan / 2 + 4 : -inSpan / 2;
    const outOffset = (outAt.get(s.key) ?? outBase) + (item.w + 2) / 2;
    const inOffset = (inAt.get(t.key) ?? inBase) + (item.w + 2) / 2;
    outAt.set(s.key, (outAt.get(s.key) ?? outBase) + item.w + 2);
    inAt.set(t.key, (inAt.get(t.key) ?? inBase) + item.w + 2);

    // Two wallets in the same column (observed downstream only) are joined by a
    // curve that bows outside the column, so no ribbon doubles back through it.
    const sameColumn = s.column === t.column;
    const sx = sameColumn ? s.x + s.r : s.x + (forward ? s.r : -s.r);
    const tx = sameColumn ? t.x + t.r : t.x - (forward ? t.r : -t.r);
    const sy = s.y + outOffset * outScale;
    const ty = t.y + inOffset * inScale;
    const cx = sameColumn ? Math.max(sx, tx) + 48 : (sx + tx) / 2;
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

  const population = {
    subject: 1,
    shown: placed.filter(node => !node.subject && !node.other).length,
    grouped: placed.filter(node => node.other).reduce((sum, node) => sum + node.wallets, 0),
    otherNodes: placed.filter(node => node.other).length,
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
    suppressed: labelRows.filter(label => !label.visible).length,
    columns: present.map(column => ({
      id: column,
      label: MAP_LABELS[column],
      at: xOf.get(column),
      count: (columns.get(column) ?? []).length,
    })),
    scale: 'Ribbon thickness follows the square root of the amount, so small flows stay visible beside large ones.',
  };
}