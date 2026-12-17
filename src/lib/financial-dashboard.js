// The financial dashboard selector: one pure model behind the ribbon, both
// rankings, the selected-wallet strip and the tab disclosures.
//
// It reads the same canonical transfer identities the route map reads, so a
// ranking can never disagree with the map. Nothing here fetches, prices or
// writes anything.
import { normalizeLegs } from './money-flow-explorer.js';
import { netOf, netDirection } from './net-direction.js';

export const BASIS_OPTIONS = [
  { id: 'churn-free', label: 'Round trips excluded' },
  { id: 'all', label: 'All observed movements' },
];

const timeOf = leg => Number(leg.time) || 0;
const isPriced = leg => leg.priced === true && leg.usd != null;

function emptyEntry(address) {
  return {
    address, label: null, usd: 0, pricedLegs: 0, unpricedLegs: 0, legs: 0,
    signatures: new Set(), first: 0, last: 0, bridge: false,
  };
}

// One row per canonical counterparty address, in the direction asked for.
function rank(list, side, labels) {
  const byAddress = new Map();
  for (const leg of list) {
    const address = side === 'in' ? leg.from : leg.to;
    if (!address) continue;
    const entry = byAddress.get(address) ?? emptyEntry(address);
    if (isPriced(leg)) { entry.usd += leg.usd; entry.pricedLegs += 1; } else entry.unpricedLegs += 1;
    entry.legs += 1;
    if (leg.signature) entry.signatures.add(leg.signature);
    const at = timeOf(leg);
    if (at && (!entry.first || at < entry.first)) entry.first = at;
    if (at > entry.last) entry.last = at;
    if (leg.bridge) entry.bridge = true;
    byAddress.set(address, entry);
  }
  return [...byAddress.values()]
    .map(entry => ({
      ...entry,
      signatures: entry.signatures.size,
      label: labels.get(entry.address) ?? null,
    }))
    .sort((a, b) => b.usd - a.usd || b.legs - a.legs || String(a.address).localeCompare(String(b.address)));
}

const withShares = (rows, total) => rows.map(row => ({ ...row, share: total > 0 ? row.usd / total : null }));

function split(rows, topN, total) {
  const shown = rows.slice(0, topN);
  const rest = rows.slice(topN);
  if (!rest.length) return { shown, other: null };
  const usd = rest.reduce((sum, row) => sum + row.usd, 0);
  return {
    shown,
    other: {
      wallets: rest.length,
      usd,
      legs: rest.reduce((sum, row) => sum + row.legs, 0),
      unpricedLegs: rest.reduce((sum, row) => sum + row.unpricedLegs, 0),
      share: total > 0 ? usd / total : null,
      rows: rest,
    },
  };
}

export function buildFinancialDashboard({ legs = [], wallet, labels = new Map(), basis = 'churn-free', topN = 5 } = {}) {
  const normalized = normalizeLegs(legs, wallet);
  const included = normalized.filter(leg => basis === 'all' || !leg.churn);
  const received = included.filter(leg => leg.to === wallet && leg.from);
  const sent = included.filter(leg => leg.from === wallet && leg.to);

  const receivedUsd = received.reduce((sum, leg) => sum + (isPriced(leg) ? leg.usd : 0), 0);
  const sentUsd = sent.reduce((sum, leg) => sum + (isPriced(leg) ? leg.usd : 0), 0);

  const incomingRows = withShares(rank(received, 'in', labels), receivedUsd);
  const outgoingRows = withShares(rank(sent, 'out', labels), sentUsd);
  const incoming = split(incomingRows, topN, receivedUsd);
  const outgoing = split(outgoingRows, topN, sentUsd);

  const priced = included.filter(isPriced).length;
  const counterparties = new Set([...incomingRows.map(row => row.address), ...outgoingRows.map(row => row.address)]);
  const times = included.map(timeOf).filter(Boolean);
  const net = netOf(receivedUsd, sentUsd);

  return {
    basis,
    wallet,
    legs: included,
    received: {
      usd: receivedUsd,
      legs: received.length,
      priced: received.filter(isPriced).length,
      unpriced: received.filter(leg => !isPriced(leg)).length,
    },
    sent: {
      usd: sentUsd,
      legs: sent.length,
      priced: sent.filter(isPriced).length,
      unpriced: sent.filter(leg => !isPriced(leg)).length,
    },
    net,
    direction: netDirection(net),
    transfers: { priced, eligible: included.length, unpriced: included.length - priced },
    incoming: { totalUsd: receivedUsd, rows: incomingRows, shown: incoming.shown, other: incoming.other },
    outgoing: { totalUsd: sentUsd, rows: outgoingRows, shown: outgoing.shown, other: outgoing.other },
    counterparties: {
      unique: counterparties.size,
      incoming: incomingRows.length,
      outgoing: outgoingRows.length,
      both: incomingRows.filter(row => outgoingRows.some(other => other.address === row.address)).length,
    },
    window: { from: times.length ? Math.min(...times) : 0, to: times.length ? Math.max(...times) : 0 },
    scaleUsd: Math.max(0, ...incomingRows.map(row => row.usd), ...outgoingRows.map(row => row.usd)),
  };
}

// One wallet's relationship to the subject, from the same rows the rankings use.
export function walletDetail(model, address) {
  if (!model || !address) return null;
  const incoming = model.incoming.rows.find(row => row.address === address) ?? null;
  const outgoing = model.outgoing.rows.find(row => row.address === address) ?? null;
  if (!incoming && !outgoing) return null;
  const receivedUsd = incoming?.usd ?? 0;
  const sentUsd = outgoing?.usd ?? 0;
  const net = netOf(receivedUsd, sentUsd);
  const tokens = new Set();
  for (const leg of model.legs) {
    if (leg.from !== address && leg.to !== address) continue;
    if (leg.symbol) tokens.add(leg.symbol);
  }
  const firsts = [incoming?.first, outgoing?.first].filter(Boolean);
  return {
    address,
    label: incoming?.label ?? outgoing?.label ?? null,
    incoming,
    outgoing,
    receivedUsd,
    sentUsd,
    net,
    direction: netDirection(net),
    receivedLegs: incoming?.legs ?? 0,
    sentLegs: outgoing?.legs ?? 0,
    signatures: (incoming?.signatures ?? 0) + (outgoing?.signatures ?? 0),
    tokens: [...tokens],
    bridge: !!(incoming?.bridge || outgoing?.bridge),
    first: firsts.length ? Math.min(...firsts) : 0,
    last: Math.max(incoming?.last ?? 0, outgoing?.last ?? 0),
    oneSided: !incoming || !outgoing,
    priced: !!(incoming?.pricedLegs || outgoing?.pricedLegs),
    unpricedLegs: (incoming?.unpricedLegs ?? 0) + (outgoing?.unpricedLegs ?? 0),
  };
}