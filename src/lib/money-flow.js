// Money Flow: the priced transfers reduced to one edge per wallet pair and
// direction, with programs and mints recognised so they never become nodes.
// Pure — the server builds the model, the UI only lays it out.
import { prepareRows, isPriced, usdOf, shortAddress, transferKey, exitFinder } from '@/lib/value-moved-analytics';
import { usd } from '@/lib/money-format';

// Not wallets: instruction programs and the mints themselves. A swap through one
// of these is drawn as an icon on the edge between the two wallets it moved
// value between, never as a stop of its own.
const PROGRAMS = new Map(Object.entries({
  '11111111111111111111111111111111': 'System Program',
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'Token Program',
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: 'Token-2022 Program',
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: 'Associated Token Account',
  ComputeBudget111111111111111111111111111111: 'Compute Budget',
  MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr: 'Memo Program',
  Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo: 'Memo Program',
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: 'Jupiter',
  JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB: 'Jupiter',
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': 'Raydium',
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: 'Raydium CLMM',
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: 'Orca Whirlpool',
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: 'Meteora',
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: 'Meteora',
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P': 'Pump.fun',
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: 'Pump.fun AMM',
  '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin': 'Serum',
  So11111111111111111111111111111111111111112: 'Wrapped SOL',
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'USDC',
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'USDT',
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: 'mSOL',
}));

const SWAP_PROGRAMS = new Set([
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  'JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB',
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8',
  'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK',
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',
  'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo',
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',
  'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA',
]);

export const ROLE_TONE = {
  subject: '#14e8b5',
  source: '#38bdf8',
  intermediary: '#64748b',
  bridge: '#9945ff',
  cex: '#f5b942',
  final: '#f05268',
  program: '#475569',
  other: '#94a3b8',
};

export const ROLE_LABEL = {
  subject: 'Subject',
  source: 'Source',
  intermediary: 'Intermediary',
  bridge: 'Bridge',
  cex: 'Exchange',
  final: 'Final wallet',
  program: 'Program',
  other: 'Other',
};

const TOKEN_COLORS = { SOL: '#14e8b5', USDC: '#38bdf8', USDT: '#26a17b' };
export const tokenTone = symbol => TOKEN_COLORS[symbol] ?? '#a78bfa';

export const shortAddr = address => shortAddress(address);

// $158.8M / $70.0M / $4.2K — one decimal, the way a flow label reads.
export function compactUsd(value) {
  const number = Number(value) || 0;
  const abs = Math.abs(number);
  if (abs >= 1e9) return `$${(number / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(number / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(number / 1e3).toFixed(1)}K`;
  // Under a thousand the exact figure is short enough to print, and a flow of a
  // few cents must never read as $0.
  return usd(number);
}

const r2 = value => Math.round((Number(value) || 0) * 100) / 100;
const stamp = (node, time) => {
  if (!time) return;
  if (!node.first || time < node.first) node.first = time;
  if (time > node.last) node.last = time;
};

function classify(address, mints) {
  const program = PROGRAMS.get(address);
  if (program) return { kind: 'program', name: program };
  if (mints.has(address)) return { kind: 'mint', name: shortAddress(address) };
  return { kind: 'wallet', name: '' };
}

// rows: stored priced transfers. Returns the wallet graph, the swap shortcuts
// that replace program hops, and the biggest value paths to a final destination.
export function buildMoneyFlow(rows, {
  wallet, labelFor = () => null, bridgeNameFor = () => null, includeChurn = false, bridge = null,
}) {
  // A leg the reconciliation attached to a bridge request is a bridge leg even
  // when the account it landed in carries no label.
  // The map classifies exits with the same contract as the analytics: the bridge
  // hops AND the verified refund locators. A verified refund is never an exit.
  const { rows: unique, churn, churnInfo } = prepareRows(rows, wallet, exitFinder(
    labelFor, bridgeNameFor, bridge?.byLocator ?? null, bridge?.refundLocators ?? null,
  ));
  const mints = new Set();
  for (const row of unique) if (row.mint) mints.add(row.mint);

  const nodes = new Map();
  const edges = new Map();
  let pricedCount = 0;
  let unpricedCount = 0;

  const touch = address => {
    if (!address) return null;
    const known = nodes.get(address);
    if (known) return known;
    const info = classify(address, mints);
    const label = labelFor(address);
    const bridge = bridgeNameFor(address) || (label?.category === 'bridge' ? label.entity || 'Bridge' : '');
    const cex = label && (label.category === 'cex_hot' || label.category === 'cex_deposit') ? label.entity || 'Exchange' : '';
    const node = {
      id: address,
      address,
      label: bridge || label?.entity || info.name || shortAddress(address),
      kind: info.kind,
      bridge: !!bridge,
      cex: !!cex,
      inUsd: 0,
      outUsd: 0,
      count: 0,
      first: 0,
      last: 0,
      loopUsd: 0,
      loopCount: 0,
      tokens: new Map(),
    };
    nodes.set(address, node);
    return node;
  };

  // Every reconciled leg, priced or not, kept as an individual event. The
  // explorer filters, aggregates and replays these; the edges below are only the
  // aggregate the older surfaces read.
  const legs = [];
  for (const row of unique) {
    const priced = isPriced(row);
    const usd = priced ? usdOf(row) : null;
    const symbol = row.symbol || 'SOL';
    const time = row.block_time ?? 0;
    const from = touch(row.from_address);
    const to = touch(row.to_address);
    if (!from || !to) continue;
    const isChurn = churn.has(transferKey(row));
    legs.push({
      id: `${row.signature}|${row.hop_index ?? 0}|${row.mint ?? ''}|${row.from_address}|${row.to_address}`,
      signature: row.signature ?? '',
      hopIndex: row.hop_index ?? 0,
      from: from.id,
      to: to.id,
      usd,
      priced,
      symbol,
      mint: row.mint ?? '',
      amount: Number(row.amount) || 0,
      time,
      confidence: row.confidence ?? '',
      source: row.source ?? '',
      churn: isChurn,
      program: from.kind !== 'wallet' || to.kind !== 'wallet',
      bridge: !!(from.bridge || to.bridge),
      entity: !!(from.cex || to.cex),
    });
    if (!priced) { unpricedCount += 1; continue; }
    pricedCount += 1;
    // Churn is a leg and its exact return, not value that moved: it becomes a
    // badge on the wallet instead of two edges, unless it is shown.
    if (!includeChurn && isChurn) {
      const peer = row.direction === 'out' ? to : from;
      peer.loopUsd += usd;
      peer.loopCount += 1;
      continue;
    }
    const id = `${from.id}>${to.id}`;
    let edge = edges.get(id);
    if (!edge) {
      edge = { id, source: from.id, target: to.id, usd: 0, count: 0, first: time, last: time, tokens: new Map() };
      edges.set(id, edge);
    }
    edge.usd += usd;
    edge.count += 1;
    if (time) {
      edge.first = edge.first ? Math.min(edge.first, time) : time;
      edge.last = Math.max(edge.last, time);
    }
    const token = edge.tokens.get(symbol) ?? { symbol, usd: 0, count: 0 };
    token.usd += usd;
    token.count += 1;
    edge.tokens.set(symbol, token);

    from.outUsd += usd;
    from.count += 1;
    to.inUsd += usd;
    to.count += 1;
    for (const node of [from, to]) {
      const perToken = node.tokens.get(symbol) ?? { symbol, usd: 0, count: 0 };
      perToken.usd += usd;
      perToken.count += 1;
      node.tokens.set(symbol, perToken);
      stamp(node, time);
    }
  }

  const programIds = new Set([...nodes.values()].filter(node => node.kind !== 'wallet').map(node => node.id));

  // A program with one wallet in and one wallet out is a swap: the two wallets
  // are connected directly, with the swap marked on the edge.
  const swaps = [];
  for (const id of programIds) {
    const inbound = [...edges.values()].filter(edge => edge.target === id && !programIds.has(edge.source));
    const outbound = [...edges.values()].filter(edge => edge.source === id && !programIds.has(edge.target));
    if (inbound.length !== 1 || outbound.length !== 1) continue;
    const from = inbound[0].source;
    const to = outbound[0].target;
    if (from === to) continue;
    const usd = Math.min(inbound[0].usd, outbound[0].usd);
    if (!(usd > 0)) continue;
    swaps.push({
      id: `swap:${from}>${to}:${id}`,
      source: from,
      target: to,
      usd: r2(usd),
      count: inbound[0].count,
      first: Math.min(inbound[0].first, outbound[0].first),
      last: Math.max(inbound[0].last, outbound[0].last),
      swap: true,
      swapName: SWAP_PROGRAMS.has(id) ? PROGRAMS.get(id) : '',
      tokens: [...outbound[0].tokens.values()].map(token => ({ ...token, usd: r2(token.usd) })),
    });
  }

  // Roles come from the wallet graph alone: who funded the subject, who passed
  // value on, and who kept it.
  const walletEdges = [...edges.values()].filter(edge => !programIds.has(edge.source) && !programIds.has(edge.target));
  const outDegree = new Map();
  const sendsToSubject = new Set();
  const receivesFromSubject = new Set();
  for (const edge of [...walletEdges, ...swaps]) {
    outDegree.set(edge.source, (outDegree.get(edge.source) ?? 0) + 1);
    if (edge.target === wallet) sendsToSubject.add(edge.source);
    if (edge.source === wallet) receivesFromSubject.add(edge.target);
  }

  for (const node of nodes.values()) {
    if (node.id === wallet) node.role = 'subject';
    else if (node.bridge) node.role = 'bridge';
    else if (node.cex) node.role = 'cex';
    else if (node.kind !== 'wallet') node.role = 'program';
    else if (sendsToSubject.has(node.id) && !receivesFromSubject.has(node.id)) node.role = 'source';
    else if (outDegree.get(node.id) > 0) node.role = 'intermediary';
    else node.role = 'final';
    node.totalUsd = node.inUsd + node.outUsd;
    node.netUsd = node.outUsd - node.inUsd;
  }

  // Biggest value paths from the subject to a place the money stopped.
  const adjacency = new Map();
  for (const edge of [...walletEdges, ...swaps]) {
    const list = adjacency.get(edge.source) ?? [];
    list.push(edge);
    adjacency.set(edge.source, list);
  }
  for (const list of adjacency.values()) list.sort((a, b) => b.usd - a.usd);
  const paths = [];
  const seen = new Set();
  const walk = (id, trail, visited, value) => {
    if (paths.length >= 600) return;
    const next = (adjacency.get(id) ?? []).filter(edge => !visited.has(edge.target));
    const node = nodes.get(id);
    const terminal = !next.length || node?.bridge || node?.cex || (node && node.kind !== 'wallet');
    if (trail.length && (terminal || trail.length >= 4)) {
      const key = trail.map(edge => edge.id).join('|');
      if (!seen.has(key)) {
        seen.add(key);
        paths.push({
          id: `path:${key}`,
          edgeIds: trail.map(edge => edge.id),
          nodeIds: [wallet, ...trail.map(edge => edge.target)],
          usd: r2(value),
          hops: trail.length,
          start: Math.min(...trail.map(edge => edge.first || 0)) || 0,
          end: Math.max(...trail.map(edge => edge.last || 0)) || 0,
        });
      }
    }
    if (trail.length >= 4) return;
    for (const edge of next) walk(edge.target, [...trail, edge], new Set([...visited, edge.target]), Math.min(value, edge.usd));
  };
  walk(wallet, [], new Set([wallet]), Infinity);

  const times = { min: 0, max: 0 };
  for (const edge of edges.values()) {
    if (!times.min || (edge.first && edge.first < times.min)) times.min = edge.first || times.min;
    if (edge.last > times.max) times.max = edge.last;
  }

  // Which legs the graph draws: the subject's own transfers, and the transfers
  // between counterparties that are context for the path. Kept separate so a
  // reader can see how much of the picture is the subject's own activity.
  let subjectPriced = 0;
  let subjectUnpriced = 0;
  let thirdPartyPriced = 0;
  let thirdPartyUnpriced = 0;
  for (const row of unique) {
    const subject = row.direction === 'out' || row.direction === 'in';
    if (isPriced(row)) {
      if (subject) subjectPriced += 1; else thirdPartyPriced += 1;
    } else if (subject) subjectUnpriced += 1; else thirdPartyUnpriced += 1;
  }

  return {
    wallet,
    nodes: [...nodes.values()].map(node => ({
      ...node,
      inUsd: r2(node.inUsd),
      outUsd: r2(node.outUsd),
      netUsd: r2(node.netUsd),
      totalUsd: r2(node.totalUsd),
      loopUsd: r2(node.loopUsd),
      tokens: [...node.tokens.values()].sort((a, b) => b.usd - a.usd).slice(0, 6).map(token => ({ ...token, usd: r2(token.usd) })),
    })),
    edges: [...edges.values()].map(edge => {
      const tokens = [...edge.tokens.values()].sort((a, b) => b.usd - a.usd).map(token => ({ ...token, usd: r2(token.usd) }));
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        usd: r2(edge.usd),
        count: edge.count,
        first: edge.first,
        last: edge.last,
        program: programIds.has(edge.source) || programIds.has(edge.target),
        swap: false,
        symbol: tokens[0]?.symbol ?? 'SOL',
        tokens,
      };
    }),
    swaps,
    // Ranked over the whole graph, not a truncated list: a presentation limit
    // belongs to the surface that presents, after its own filters are applied.
    paths: paths.sort((a, b) => b.usd - a.usd),
    legs,
    times,
    churn: churnInfo,
    totals: {
      priced: pricedCount, unpriced: unpricedCount, subjectPriced, subjectUnpriced, thirdPartyPriced, thirdPartyUnpriced,
    },
  };
}