// Bridge hop detection. Every detector reads the registry in bridges.js, so a
// new bridge is one registry entry plus its lookup.
//
// Funds move in two shapes: an ordinary transfer to a bridge address, or a burn
// or escrow inside a bridge instruction (Circle CCTP, Wormhole SPL, Mayan
// Swift). The second leaves no transfer row, so the wallet's own balance
// movement decides what was bridged.
//
// Exactly one hop is recorded per transaction and bridge: the largest token
// that moved, never the SOL fee or rent legs beside it.

import { formatUnits } from '@/components/Amount';
import { bridges, matchBridge, orderDestination, relayOrderId, routerFor, chainName } from '@/lib/bridges';
import { isDust } from '@/lib/trace-insights';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOL = 'SOL';
const SOL_DECIMALS = 9;
// 0.01 SOL: transaction fees and rent legs sit far below this.
const SOL_FLOOR = 10_000_000n;

// deBridge first, then outer protocols, then the rails they can ride on.
const ranked = [...bridges].sort((a, b) => (a.rank ?? 50) - (b.rank ?? 50));

const human = asset => {
  const value = Number(formatUnits(asset.units, asset.decimals ?? 0).replaceAll(',', ''));
  return Number.isFinite(value) ? value : 0;
};

const biggest = list => list.reduce((top, asset) => (!top || human(asset) > human(top) ? asset : top), null);

// Native SOL and wrapped SOL are one asset to a reader of the trace.
const WSOL = 'So11111111111111111111111111111111111111112';
const assetKey = item => (item?.token === 'SOL' || item?.token === WSOL ? 'SOL' : String(item?.token ?? ''));

// Which way the funds went is a question about the subject's own endpoint, not
// about the size of two numbers. 1,500 SOL and 85,528 PYUSD cannot be ordered by
// quantity, so a transaction that moves different assets on each side is decided
// from the instructions it invoked, and marked unresolved when they say nothing.
function directionEvidence(row, bridge, out, incoming) {
  if (out && !incoming) {
    return { direction: 'out', evidence: 'the subject lost the asset in a transaction that invoked the bridge program' };
  }
  if (incoming && !out) {
    return { direction: 'in', evidence: 'the subject gained the asset in a transaction that invoked the bridge program' };
  }
  if (!out && !incoming) return null;
  if (assetKey(out) === assetKey(incoming)) {
    return { direction: human(out) >= human(incoming) ? 'out' : 'in', evidence: 'both sides moved the same asset, so the larger side decides' };
  }
  const programs = row.programs ?? [];
  const deposit = bridge.depositPrograms ?? bridge.programs ?? [];
  if (deposit.some(program => programs.includes(program))) {
    return { direction: 'out', evidence: `the transaction invoked the ${bridge.name} deposit program and supplied funds to it` };
  }
  return { direction: 'unresolved', evidence: 'the two sides moved different assets and the invoked instructions do not establish direction' };
}

const asset = (token, units, decimals) => {
  const value = BigInt(units);
  return { token, decimals: Number.isInteger(decimals) ? decimals : 0, units: (value < 0n ? -value : value).toString() };
};

// What the traced wallet gained and lost in this transaction. Deltas are the
// only evidence for a burn or escrow, and they also collapse the fee and rent
// legs a transfer list reports separately.
function deltaAssets(row, bridge) {
  const deltas = row.deltas;
  if (!deltas) return null;
  const out = [];
  const into = [];
  for (const entry of deltas.tokens ?? []) {
    if (bridge.id === 'cctp' && entry.t !== USDC) continue;
    const units = BigInt(entry.u ?? '0');
    if (units === 0n) continue;
    const moved = asset(entry.t, units, entry.d ?? 0);
    if (isDust(moved)) continue;
    (units < 0n ? out : into).push(moved);
  }
  const sol = BigInt(deltas.sol ?? '0');
  const solMoved = (sol < 0n ? -sol : sol) >= SOL_FLOOR;
  // Native SOL only stands in when no token moved on that side: in every other
  // case the lamport change is the fee and rent leg of the token movement.
  return {
    out: biggest(out) ?? (solMoved && sol < 0n ? asset(SOL, sol, SOL_DECIMALS) : null),
    in: biggest(into) ?? (solMoved && sol > 0n ? asset(SOL, sol, SOL_DECIMALS) : null),
  };
}

// Saved traces from before balance deltas were stored still detect from the
// transfer list, with the same one-hop and no-dust-leg rules.
function flowAssets(row, root, bridge) {
  const usable = flow => !isDust(flow)
    && (bridge.id !== 'cctp' || flow.token === USDC)
    && !(flow.token === SOL && BigInt(flow.units) < SOL_FLOOR);
  const pick = list => biggest(list.map(flow => asset(flow.token, flow.units, flow.decimals)));
  const out = pick(row.transfers.filter(flow => flow.a === root && flow.b !== root && usable(flow)));
  const into = pick(row.transfers.filter(flow => flow.b === root && flow.a !== root && usable(flow)));
  if (!out && !into) return null;
  return { out, in: into };
}

// Which bridge moved the funds: deBridge keeps its precedence, an outer
// protocol (Mayan, Relay) wins over the rail it rides on (CCTP, Wormhole), and
// a bridge that only passes a message never counts.
function bridgeFor(row) {
  const programs = row.programs ?? [];
  const matched = matchBridge(row);
  if (matched?.id === 'debridge') return { bridge: matched, viaRail: '' };
  const present = ranked.filter(bridge => (bridge.transferPrograms ?? bridge.programs).some(program => programs.includes(program)));
  if (!present.length) return null;
  const outer = present.filter(bridge => !bridge.rail);
  const rails = present.filter(bridge => bridge.rail);
  const bridge = outer[0] ?? rails[0] ?? null;
  if (!bridge) return null;
  return { bridge, viaRail: outer.length && rails.length ? rails[0].id : '' };
}

function rowHop(row, root, bridge, viaRail) {
  const deltas = deltaAssets(row, bridge);
  // Deltas win; the transfer list only stands in when they show no movement.
  const assets = deltas?.out || deltas?.in ? deltas : flowAssets(row, root, bridge) ?? deltas;
  if (!assets) return null;
  const { out, in: incoming } = assets;
  const decided = directionEvidence(row, bridge, out, incoming);
  if (!decided) return null;
  const { direction } = decided;
  // deBridge keeps its original outbound-only reading.
  if (bridge.id === 'debridge' && direction !== 'out') return null;
  const moved = (direction === 'in' ? incoming : out) ?? incoming ?? out;
  // The transfer legs that carry this request: same asset, same direction, and
  // the amount closest to the hop's own balance movement, which includes the fee
  // and rent legs beside the transfer. Legs of identical size are all kept, so a
  // request settled over several legs stays one request.
  const wanted = assetKey(moved);
  const legs = (row.transfers ?? [])
    .map((flow, index) => ({ flow, index }))
    .filter(({ flow }) => assetKey(flow) === wanted
      && (direction === 'in' ? flow.b === root && flow.a !== root : flow.a === root && flow.b !== root));
  const target = human(moved);
  let closest = null;
  for (const leg of legs) {
    const gap = Math.abs(human(leg.flow) - target);
    if (!closest || gap < closest.gap) closest = { ...leg, gap };
  }
  // A second leg of the same size going to another recipient is a different
  // transfer. Two equally plausible legs leave the association unresolved instead
  // of both being assigned to the request.
  const size = closest ? human(closest.flow) : 0;
  const tie = closest
    ? legs.filter(leg => leg.index !== closest.index
      && Math.abs(human(leg.flow) - size) <= Math.max(1e-12, Math.abs(size) * 1e-9))
    : [];
  const counterparty = closest?.flow ?? null;
  const order = bridge.id === 'debridge' ? row.orders?.[0] ?? null : null;
  return {
    key: `${row.sig}:${bridge.id}:${direction}`,
    signature: row.sig,
    time: row.time,
    bridge,
    token: moved.token,
    units: moved.units,
    decimals: moved.decimals,
    program: counterparty ? (direction === 'out' ? counterparty.b : counterparty.a) : '',
    order,
    parsedDestination: orderDestination(order),
    // ── normalized hop fields ──
    bridgeId: bridge.id,
    bridgeName: bridge.name,
    direction,
    // How the direction was established, and which transfer legs carry it, so a
    // financial engine can associate priced legs to this request instead of
    // guessing from the receiving address.
    directionEvidence: decided.evidence,
    assetKey: wanted,
    transferIndex: closest?.index ?? null,
    // The one leg this request moved, and whether another leg was equally
    // plausible. Nothing else is assigned to the request.
    legIndices: closest ? [closest.index] : [],
    ambiguous: tie.length > 0,
    solanaSignature: row.sig,
    blockTime: row.time,
    sentAmount: direction === 'out' ? moved.units : '',
    sentToken: direction === 'out' ? moved.token : '',
    receivedAmount: direction === 'in' ? moved.units : order?.takeAmount ?? '',
    receivedToken: direction === 'in' ? moved.token : order?.takeMeta?.symbol ?? '',
    receivedDecimals: direction === 'in' ? moved.decimals : null,
    destChain: order?.chainName ?? '',
    sourceChain: '',
    destAddress: order?.receiver ?? '',
    sourceAddress: '',
    sourceTxHash: '',
    destTxHash: '',
    status: '',
    bridgeOrderId: bridge.id === 'relay' ? relayOrderId(row) : '',
    routedVia: routerFor(row.programs),
    viaRail,
    enrichment: bridge.id === 'debridge'
      ? (order?.receiver ? 'resolved' : 'unavailable')
      : 'pending',
    explorerUrl: bridge.explorer(row.sig),
    explorerName: bridge.explorerName,
  };
}

// hidden = signatures the poisoning filter removed, so dust never becomes a hop.
export function bridgeHops(view, { hidden } = {}) {
  const hops = new Map();
  for (const row of view.rows) {
    if (row.failed || hidden?.has(row.sig)) continue;
    const found = bridgeFor(row);
    if (!found || found.bridge.id === 'allbridge') continue;
    const hop = rowHop(row, view.root, found.bridge, found.viaRail);
    if (hop && !hops.has(hop.key)) hops.set(hop.key, hop);
  }
  return [...hops.values()].sort((a, b) => b.time - a.time);
}

// A hop whose direction the evidence could not establish is neither outbound nor
// inbound: it is counted as unresolved instead of being assigned a side.
export const outboundHops = hops => hops.filter(hop => hop.direction === 'out');
export const inboundHops = hops => hops.filter(hop => hop.direction === 'in');
export const unresolvedHops = hops => hops.filter(hop => hop.direction === 'unresolved');

export const hopChain = hop => hop.direction === 'in'
  ? hop.sourceChain || hop.order?.chainName || ''
  : hop.destChain || hop.order?.chainName || '';

export const hopAddress = hop => hop.direction === 'in'
  ? hop.sourceAddress || ''
  : hop.destAddress || hop.order?.receiver || '';

export const hopReceived = hop => hop.receivedFormatted
  || (hop.order?.takeAmount
    ? `${formatUnits(hop.order.takeAmount, hop.order.takeMeta?.decimals ?? 0)} ${hop.order.takeMeta?.symbol ?? ''}`.trim()
    : '');

export function bridgeCounts(hops) {
  const counts = new Map();
  for (const hop of hops) counts.set(hop.bridgeName, (counts.get(hop.bridgeName) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

// Lookup results are merged in as they resolve; the detected hop is always kept.
export function applyEnrichment(hops, rows) {
  if (!rows || !Object.keys(rows).length) return hops;
  return hops.map(hop => {
    const extra = rows[`${hop.bridgeId}:${hop.signature}`];
    if (!extra) return hop;
    const next = { ...hop };
    if (extra.enrichment) next.enrichment = extra.enrichment;
    if (extra.destChain && !next.destChain) next.destChain = extra.destChain;
    if (extra.sourceChain && !next.sourceChain) next.sourceChain = extra.sourceChain;
    if (extra.destAddress && !next.destAddress) next.destAddress = extra.destAddress;
    if (extra.sourceAddress && !next.sourceAddress) next.sourceAddress = extra.sourceAddress;
    if (extra.receivedFormatted) next.receivedFormatted = extra.receivedFormatted;
    if (extra.receivedAmount && !next.receivedAmount) {
      next.receivedAmount = extra.receivedAmount;
      next.receivedToken = extra.receivedToken ?? next.receivedToken;
    }
    if (extra.destTxHash) next.destTxHash = extra.destTxHash;
    if (extra.sourceTxHash && !next.sourceTxHash) next.sourceTxHash = extra.sourceTxHash;
    if (extra.status) next.status = extra.status;
    if (extra.bridgeOrderId && !next.bridgeOrderId) next.bridgeOrderId = extra.bridgeOrderId;
    return next;
  });
}

export { chainName };