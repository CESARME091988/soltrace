// The visualization data contract.
//
// The peer map is keyed by wallet address, and each peer holds the transfer legs it
// exchanged with the subject. This adapter reads that structure once and produces
// nodes and edges, so no renderer has to invent an identity from an array index or
// do arithmetic on a transfer array. Counts are array lengths. Dollars appear only
// when the priced payload supplies them, so an unpriced wallet is never sized as if
// its value were zero.

export const DIRECTION_LABEL = {
  in: 'Incoming only',
  out: 'Outgoing only',
  both: 'Bidirectional',
  unknown: 'Direction not established',
};

const isPeer = value => !!value && Array.isArray(value.in) && Array.isArray(value.out);

// Accepts the peer map itself, or its entries. An array of peers without their
// keys carries no stable identity, so it yields nothing rather than made-up names.
export function peerEntries(peers) {
  if (peers instanceof Map) return [...peers.entries()].filter(([address, peer]) => typeof address === 'string' && isPeer(peer));
  if (Array.isArray(peers)) return peers.filter(entry => Array.isArray(entry) && typeof entry[0] === 'string' && isPeer(entry[1]));
  return [];
}

const legs = (list, direction) => (list ?? []).map(flow => ({
  signature: flow.t?.sig ?? null,
  time: flow.t?.time ?? null,
  legIndex: flow.legIndex ?? null,
  token: flow.token ?? null,
  units: flow.units ?? null,
  decimals: flow.decimals ?? null,
  direction,
}));

const round2 = value => Math.round(value * 100) / 100;

export function buildNetworkGraph({ root, peers, labelFor = () => null, depthOf, priced = null } = {}) {
  const priceByAddress = new Map((priced ?? []).map(row => [row.address, row]));
  const nodes = peerEntries(peers).map(([address, peer]) => {
    const positive = ref => /^\d+$/.test(String(ref.units)) && BigInt(ref.units) > 0n;
    const inRefs = legs(peer.in, 'in').filter(positive);
    const outRefs = legs(peer.out, 'out').filter(positive);
    const signatures = new Set([...inRefs, ...outRefs].map(ref => ref.signature).filter(Boolean));
    const label = labelFor(address) ?? null;
    const price = priceByAddress.get(address) ?? null;
    const pricedLegs = price ? (price.pricedIn ?? 0) + (price.pricedOut ?? 0) : 0;
    const valued = pricedLegs > 0;
    return {
      id: address,
      address,
      kind: 'counterparty',
      inCount: inRefs.length,
      outCount: outRefs.length,
      count: inRefs.length + outRefs.length,
      txCount: signatures.size,
      signatures: [...signatures],
      inRefs,
      outRefs,
      direction: inRefs.length && outRefs.length ? 'both' : outRefs.length ? 'out' : inRefs.length ? 'in' : 'unknown',
      label: label?.entity ?? null,
      classification: label?.category ?? null,
      depth: depthOf ? depthOf(address) : 1,
      valued,
      usd: valued ? round2((price.inUsd ?? 0) + (price.outUsd ?? 0)) : null,
    };
  });

  // One edge per observed direction, each carrying the legs it represents. An
  // inbound leg runs from the counterparty to the subject; an outbound leg the
  // other way. Nothing here is drawn that was not retrieved.
  const edges = [];
  for (const node of nodes) {
    if (node.inCount) edges.push({ id: `${node.address}>${root}`, from: node.address, to: root, direction: 'in', count: node.inCount, refs: node.inRefs, address: node.address });
    if (node.outCount) edges.push({ id: `${root}>${node.address}`, from: root, to: node.address, direction: 'out', count: node.outCount, refs: node.outRefs, address: node.address });
  }

  const transactions = new Set(edges.flatMap(edge => edge.refs.map(ref => ref.signature).filter(Boolean))).size;
  return {
    root,
    subject: { id: root, address: root, kind: 'subject', direction: 'subject' },
    nodes,
    edges,
    counts: {
      discovered: nodes.length,
      edges: edges.length,
      transactions,
      inbound: nodes.reduce((sum, node) => sum + node.inCount, 0),
      outbound: nodes.reduce((sum, node) => sum + node.outCount, 0),
      bidirectional: nodes.filter(node => node.direction === 'both').length,
      valued: nodes.filter(node => node.valued).length,
    },
    hasValue: nodes.some(node => node.valued),
  };
}

// The size of a node under one metric. A value metric returns null when the wallet
// has no priced leg: the caller falls back to transfers and says so, instead of
// drawing an unpriced wallet at zero.
export function sizeOf(node, sizeBy = 'transfers') {
  if (sizeBy === 'value') return node.valued && typeof node.usd === 'number' ? node.usd : null;
  if (sizeBy === 'transactions') return node.txCount;
  return node.count;
}

export function sizedNodes(nodes, sizeBy = 'transfers') {
  return nodes.map(node => {
    const size = sizeOf(node, sizeBy);
    return { ...node, size: size ?? node.count, sizedBy: size === null ? 'transfers' : sizeBy };
  });
}

// Everything above the display limit is grouped, never dropped: each cluster keeps
// its member addresses, so every retrieved relationship stays reachable.
export function aggregateNodes(nodes, { limit = 120, maxClusters = 24 } = {}) {
  const ranked = [...nodes].sort((a, b) => b.count - a.count || a.address.localeCompare(b.address, 'en'));
  const shown = ranked.slice(0, Math.max(0, limit));
  const rest = ranked.slice(limit);
  const clusters = [];
  // A large investigation is grouped into a bounded number of clusters, so the
  // canvas never fills with cluster marks. No member is dropped: each cluster
  // keeps the addresses it holds.
  const per = Math.max(12, Math.ceil(rest.length / Math.max(1, maxClusters)));
  for (let i = 0; i < rest.length; i += per) {
    const members = rest.slice(i, i + per);
    clusters.push({
      id: `cluster-${clusters.length + 1}`,
      kind: 'cluster',
      members: members.map(member => member.address),
      nodes: members,
      count: members.reduce((sum, member) => sum + member.count, 0),
      inCount: members.reduce((sum, member) => sum + member.inCount, 0),
      outCount: members.reduce((sum, member) => sum + member.outCount, 0),
      direction: members.every(member => member.direction === 'in') ? 'in' : members.every(member => member.direction === 'out') ? 'out' : 'both',
    });
  }
  return { shown, clusters, counts: { discovered: nodes.length, displayed: shown.length, aggregated: rest.length } };
}

// What a relationship is called in words, so colour is never the only signal.
export const directionText = direction => DIRECTION_LABEL[direction] ?? DIRECTION_LABEL.unknown;

// The accessible evidence list, as one row per wallet. Shown and grouped nodes are
// the two halves of one partition, and the de-duplication here means a wallet that
// is temporarily promoted out of its group still appears exactly once.
export function evidenceRows({ shown = [], clusters = [] } = {}) {
  const rows = [];
  const seen = new Set();
  const add = (node, clusterId) => {
    if (!node || typeof node.id !== 'string' || seen.has(node.id)) return;
    seen.add(node.id);
    rows.push({ node, clusterId });
  };
  for (const node of shown) add(node, null);
  for (const cluster of clusters) for (const node of cluster.nodes ?? []) add(node, cluster.id);
  return rows;
}