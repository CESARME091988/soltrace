// Bridge hop detection. Every detector reads the registry in bridges.js, so a
// new bridge is one registry entry plus its lookup.
//
// A hop is only recorded when the traced wallet's own balance moved: the
// transfer either leaves the wallet into a bridge (out) or arrives from one
// (in). Dust is filtered first, and protocol-maintenance calls never become
// hops because they move no user funds.

import { formatUnits } from '@/components/Amount';
import { bridges, matchBridge, orderDestination, relayOrderId, routerFor, chainName } from '@/lib/bridges';
import { isDust } from '@/lib/trace-insights';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

// deBridge first, then outer protocols, then the rails they can ride on.
const ranked = [...bridges].sort((a, b) => (a.rank ?? 50) - (b.rank ?? 50));

const human = flow => {
  const value = Number(formatUnits(flow.units, flow.decimals).replaceAll(',', ''));
  return Number.isFinite(value) ? value : 0;
};

const sum = flows => flows.reduce((total, flow) => total + human(flow), 0);

// One hop per transfer, so several tokens of the same bridge call collapse to
// the largest one instead of flooding the list.
function dominant(flows) {
  const byToken = new Map();
  for (const flow of flows) {
    const entry = byToken.get(flow.token) ?? { token: flow.token, decimals: flow.decimals, units: 0n, value: 0 };
    entry.units += BigInt(flow.units);
    entry.value += human(flow);
    byToken.set(flow.token, entry);
  }
  return [...byToken.values()].sort((a, b) => b.value - a.value)[0] ?? null;
}

// deBridge keeps its original detection and order decoding untouched.
function debridgeHops(row, root, bridge) {
  const order = row.orders?.[0] ?? null;
  const hops = [];
  for (const flow of row.transfers) {
    if (flow.a !== root || flow.b === root || BigInt(flow.units) <= 0n) continue;
    hops.push({
      key: `${row.sig}:${flow.b}:${flow.token}:${flow.units}`,
      signature: row.sig,
      time: row.time,
      bridge,
      token: flow.token,
      units: flow.units,
      decimals: flow.decimals,
      program: flow.b,
      order,
      parsedDestination: orderDestination(order),
      // ── normalized hop fields (optional, additive) ──
      bridgeId: bridge.id,
      bridgeName: bridge.name,
      direction: 'out',
      solanaSignature: row.sig,
      blockTime: row.time,
      sentAmount: flow.units,
      sentToken: flow.token,
      receivedAmount: order?.takeAmount ?? '',
      receivedToken: order?.takeMeta?.symbol ?? '',
      destChain: order?.chainName ?? '',
      sourceChain: '',
      destAddress: order?.receiver ?? '',
      sourceAddress: '',
      destTxHash: '',
      status: '',
      bridgeOrderId: '',
      routedVia: routerFor(row.programs),
      viaRail: '',
      enrichment: order?.receiver ? 'resolved' : 'unavailable',
      explorerUrl: bridge.explorer(row.sig),
      explorerName: bridge.explorerName,
    });
  }
  return hops;
}

function detectedHop(row, root) {
  const programs = row.programs ?? [];
  const present = ranked.filter(bridge => (bridge.transferPrograms ?? bridge.programs).some(program => programs.includes(program)));
  if (!present.length) return null;

  const outFlows = row.transfers.filter(flow => flow.a === root && flow.b !== root && BigInt(flow.units) > 0n && !isDust(flow));
  const inFlows = row.transfers.filter(flow => flow.b === root && flow.a !== root && BigInt(flow.units) > 0n && !isDust(flow));
  if (!outFlows.length && !inFlows.length) return null;
  const direction = outFlows.length && inFlows.length
    ? (sum(outFlows) >= sum(inFlows) ? 'out' : 'in')
    : outFlows.length ? 'out' : 'in';

  // An outer protocol (Mayan, Relay) wins over the rail it rides on (CCTP,
  // Wormhole): one transfer never shows two hops.
  const outer = present.filter(bridge => !bridge.rail);
  const rails = present.filter(bridge => bridge.rail);
  const bridge = outer[0] ?? rails[0];
  if (!bridge) return null;
  const viaRail = outer.length && rails.length ? rails[0].id : '';

  const side = direction === 'out' ? outFlows : inFlows;
  const flows = bridge.id === 'cctp' ? side.filter(flow => flow.token === USDC) : side;
  if (!flows.length) return null;
  const amount = dominant(flows);
  if (!amount) return null;

  const counterparty = direction === 'out' ? flows[0].b : flows[0].a;
  const order = bridge.id === 'debridge' ? row.orders?.[0] ?? null : null;

  return {
    key: `${row.sig}:${bridge.id}:${direction}`,
    signature: row.sig,
    time: row.time,
    bridge,
    token: amount.token,
    units: String(amount.units),
    decimals: amount.decimals,
    program: counterparty,
    order,
    parsedDestination: orderDestination(order),
    // ── normalized hop fields ──
    bridgeId: bridge.id,
    bridgeName: bridge.name,
    direction,
    solanaSignature: row.sig,
    blockTime: row.time,
    sentAmount: direction === 'out' ? String(amount.units) : '',
    sentToken: direction === 'out' ? amount.token : '',
    receivedAmount: direction === 'in' ? String(amount.units) : '',
    receivedToken: direction === 'in' ? amount.token : '',
    receivedDecimals: direction === 'in' ? amount.decimals : null,
    destChain: '',
    sourceChain: '',
    destAddress: '',
    sourceAddress: '',
    destTxHash: '',
    status: '',
    bridgeOrderId: bridge.id === 'relay' ? relayOrderId(row) : '',
    routedVia: routerFor(programs),
    viaRail,
    enrichment: 'pending',
    explorerUrl: bridge.explorer(row.sig),
    explorerName: bridge.explorerName,
  };
}

// hidden = signatures the poisoning filter removed, so dust never becomes a hop.
export function bridgeHops(view, { hidden } = {}) {
  const hops = [];
  for (const row of view.rows) {
    if (row.failed) continue;
    if (hidden?.has(row.sig)) continue;
    const matched = matchBridge(row);
    if (matched?.id === 'debridge') {
      hops.push(...debridgeHops(row, view.root, matched));
      continue;
    }
    if (matched?.id === 'allbridge') continue;
    const hop = detectedHop(row, view.root);
    if (hop) hops.push(hop);
  }
  return hops.sort((a, b) => b.time - a.time);
}

export const outboundHops = hops => hops.filter(hop => hop.direction !== 'in');
export const inboundHops = hops => hops.filter(hop => hop.direction === 'in');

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
    if (extra.status) next.status = extra.status;
    if (extra.bridgeOrderId && !next.bridgeOrderId) next.bridgeOrderId = extra.bridgeOrderId;
    return next;
  });
}

export { chainName };