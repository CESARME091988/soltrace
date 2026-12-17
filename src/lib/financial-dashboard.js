// The financial dashboard selector: one pure model behind the ribbon, both
// rankings, the selected-wallet strip and the tab disclosures.
//
// It reads the same canonical transfer identities the route map reads, so a
// ranking can never disagree with the map. Nothing here fetches, prices or
// writes anything.
//
// Two rules decide every figure below:
//
//   1. The subject's finances are the movements it took part in. A transfer
//      between two third parties that happened to share a transaction is
//      transaction context, not the subject's money, so it never enters a
//      subject total, a ranking or the subject's pricing coverage. It stays
//      observable through the expanded context scope and is disclosed here.
//   2. A movement from the subject to itself is activity, not a counterparty.
//      It creates no relationship, no ranking row and no received or sent value.
import { normalizeLegs, legId } from './money-flow-explorer.js';
import { optionalNumber } from './number-guard.js';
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

// One row per canonical counterparty address, in the direction asked for. A row
// keeps the identity of every transaction it came from, so a relationship
// observed in both directions can still be counted as unique transactions.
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
      signatureSet: entry.signatures,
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
  const signatures = new Set();
  for (const row of rest) for (const signature of row.signatureSet) signatures.add(signature);
  return {
    shown,
    other: {
      wallets: rest.length,
      usd,
      legs: rest.reduce((sum, row) => sum + row.legs, 0),
      unpricedLegs: rest.reduce((sum, row) => sum + row.unpricedLegs, 0),
      signatures: signatures.size,
      share: total > 0 ? usd / total : null,
      rows: rest,
    },
  };
}

const sumUsd = legs => legs.reduce((sum, leg) => sum + (isPriced(leg) ? leg.usd : 0), 0);
const signatureSetOf = legs => {
  const signatures = new Set();
  for (const leg of legs) if (leg.signature) signatures.add(leg.signature);
  return signatures;
};

// Two stored rows that describe one transfer but disagree about its value are a
// valuation conflict. The leg is still counted once; the disagreement is
// disclosed instead of being averaged into a figure nobody can verify.
function conflictsOf(rawLegs) {
  const byId = new Map();
  for (const raw of rawLegs ?? []) {
    if (!raw) continue;
    const id = legId(raw);
    const usd = optionalNumber(raw.usd);
    const values = byId.get(id) ?? new Set();
    if (usd != null) values.add(usd);
    byId.set(id, values);
  }
  let count = 0;
  for (const values of byId.values()) if (values.size > 1) count += 1;
  return count;
}

// The pricing coverage of the subject's own movements, stated as one of five
// distinct states so no surface has to guess what an absent figure means.
const coverageOf = (legs, priced) => {
  if (!legs.length) return { state: 'empty', legs: 0, priced: 0, unpriced: 0 };
  if (!priced.length) return { state: 'none', legs: legs.length, priced: 0, unpriced: legs.length };
  if (priced.length === legs.length) return { state: 'full', legs: legs.length, priced: priced.length, unpriced: 0 };
  return { state: 'partial', legs: legs.length, priced: priced.length, unpriced: legs.length - priced.length };
};

export function buildFinancialDashboard({ legs = [], wallet, labels = new Map(), basis = 'churn-free', topN = 5 } = {}) {
  const normalized = normalizeLegs(legs, wallet);
  const included = normalized.filter(leg => basis === 'all' || !leg.churn);

  // The canonical direction classification, used exactly as the map uses it.
  const inbound = included.filter(leg => leg.direction === 'in');
  const outbound = included.filter(leg => leg.direction === 'out');
  const self = included.filter(leg => leg.direction === 'self');
  const unknown = included.filter(leg => !leg.from || !leg.to);
  const context = included.filter(leg => leg.direction === 'context' && leg.from && leg.to);
  const unresolved = included.filter(leg => !leg.signature);
  const conflicting = conflictsOf(legs);

  // The subject population: the movements the subject actually took part in.
  // Context and self-transfers are excluded from every subject figure below.
  const subject = [...inbound, ...outbound];
  const subjectPriced = subject.filter(isPriced);
  const coverage = coverageOf(subject, subjectPriced);

  const receivedUsd = sumUsd(inbound);
  const sentUsd = sumUsd(outbound);
  const incomingRows = withShares(rank(inbound, 'in', labels), receivedUsd);
  const outgoingRows = withShares(rank(outbound, 'out', labels), sentUsd);
  const incoming = split(incomingRows, topN, receivedUsd);
  const outgoing = split(outgoingRows, topN, sentUsd);

  // An entirely unpriced population, and a subject population with no movement
  // in it at all, have no net: neither is balanced, and no side may be read as
  // zero merely because nothing was observed.
  const unvalued = coverage.state === 'none' || coverage.state === 'empty';
  const net = unvalued ? null : netOf(receivedUsd, sentUsd);
  const netState = unvalued ? 'unknown' : coverage.state === 'partial' ? 'subtotal' : 'complete';

  const counterparties = new Set([...incomingRows.map(row => row.address), ...outgoingRows.map(row => row.address)]);
  const times = subject.map(timeOf).filter(Boolean);
  const transactions = signatureSetOf(subject);

  return {
    basis,
    wallet,
    legs: subject,
    populations: {
      inbound: inbound.length,
      outbound: outbound.length,
      self: self.length,
      context: context.length,
      unknown: unknown.length,
      unresolved: unresolved.length,
      conflicting,
    },
    coverage,
    received: {
      usd: receivedUsd,
      legs: inbound.length,
      priced: inbound.filter(isPriced).length,
      unpriced: inbound.filter(leg => !isPriced(leg)).length,
      signatures: signatureSetOf(inbound).size,
    },
    sent: {
      usd: sentUsd,
      legs: outbound.length,
      priced: outbound.filter(isPriced).length,
      unpriced: outbound.filter(leg => !isPriced(leg)).length,
      signatures: signatureSetOf(outbound).size,
    },
    net,
    direction: netDirection(net),
    netState,
    transfers: {
      priced: coverage.priced,
      eligible: coverage.legs,
      unpriced: coverage.unpriced,
      context: context.length,
      self: self.length,
      unknown: unknown.length,
      unresolved: unresolved.length,
      conflicting,
      transactions: transactions.size,
    },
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
// Transactions are the union of the canonical identities on both sides: one
// transaction that moved money in both directions is one transaction.
export function walletDetail(model, address) {
  if (!model || !address) return null;
  const incoming = model.incoming.rows.find(row => row.address === address) ?? null;
  const outgoing = model.outgoing.rows.find(row => row.address === address) ?? null;
  if (!incoming && !outgoing) return null;

  const signatures = new Set();
  for (const signature of incoming?.signatureSet ?? []) signatures.add(signature);
  for (const signature of outgoing?.signatureSet ?? []) signatures.add(signature);

  const receivedUsd = incoming?.usd ?? 0;
  const sentUsd = outgoing?.usd ?? 0;
  const unpricedLegs = (incoming?.unpricedLegs ?? 0) + (outgoing?.unpricedLegs ?? 0);
  const legs = (incoming?.legs ?? 0) + (outgoing?.legs ?? 0);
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
    legs,
    signatures: signatures.size,
    tokens: [...tokens],
    bridge: !!(incoming?.bridge || outgoing?.bridge),
    first: firsts.length ? Math.min(...firsts) : 0,
    last: Math.max(incoming?.last ?? 0, outgoing?.last ?? 0),
    oneSided: !incoming || !outgoing,
    priced: !!(incoming?.pricedLegs || outgoing?.pricedLegs),
    unpricedLegs,
    // A relationship priced on one side only is a priced subtotal, not a total.
    partial: unpricedLegs > 0,
  };
}

// The evidence filter for one selected wallet.
//
// It carries its own identity, because the table caches by that identity: two
// different wallets must never share one cached page. The identity names the
// basis too, so switching between round trips excluded and all movements is a
// different question with a different answer.
export function walletEvidenceFilter({ address, label = '', transfers = 0, unpriced = 0, basis = 'churn-free' } = {}) {
  if (!address) return null;
  return {
    id: `${basis}:${address}`,
    address,
    label: label || address,
    addresses: [address],
    transfers,
    unpriced,
    basis,
  };
}