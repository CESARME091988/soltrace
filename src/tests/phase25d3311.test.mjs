// Checkpoint 2.5D.3.3.1.1 — financial dashboard integrity.
//
// Each block below reproduces one independently identified defect, states the
// expected behaviour, and would fail against the previous implementation. The
// HYLO block then reconciles the dashboard against the route map on the stored
// fixture, under both movement bases.
//
// Run with: node --test src/tests/phase25d3311.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { buildFinancialDashboard, walletDetail, walletEvidenceFilter } from '../lib/financial-dashboard.js';
import { buildExplorerModel, initialFilters, withBasis } from '../lib/money-flow-explorer.js';
import { netOf, netDirection, netHeadline, netMagnitude } from '../lib/net-direction.js';
import { rowPrice, rowValue } from '../lib/priced-row-figures.js';
import { clearWalletFocus, onWalletFocus, requestWalletFocus } from '../lib/workspace-focus.js';

const SUBJECT = 'SUBJECTwallet111111111111111111111111111111';
const A = 'CounterpartyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const B = 'CounterpartyBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

const leg = (over = {}) => ({
  signature: 'sig', hopIndex: 0, from: A, to: SUBJECT, usd: 100, priced: true, time: 100, ...over,
});

const approx = (actual, expected, message, epsilon = 1e-6) => assert.ok(
  Math.abs(Number(actual) - Number(expected)) <= epsilon,
  `${message}: ${actual} != ${expected}`,
);

const fixture = name => JSON.parse(fs.readFileSync(path.join('src', 'tests', 'fixtures', name), 'utf8'));

// ── 1. subject scope ───────────────────────────────────────
test('a third-party context leg is not the subject\'s money', () => {
  const legs = [
    leg({ signature: 'TX', from: A, to: SUBJECT, usd: 100 }),
    leg({ signature: 'TX', from: SUBJECT, to: A, usd: 40 }),
    leg({ signature: 'TX', from: A, to: B, usd: null, priced: false }),
  ];
  const model = buildFinancialDashboard({ legs, wallet: SUBJECT });
  assert.equal(model.transfers.eligible, 2, 'the subject population is the two legs it took part in');
  assert.equal(model.transfers.priced, 2);
  assert.equal(model.coverage.state, 'full', 'subject coverage is 100%');
  assert.equal(model.populations.context, 1, 'the third-party leg is disclosed separately');
  assert.equal(model.counterparties.unique, 1, 'a third party is not a subject counterparty');
});

test('the context population is never mixed into a subject denominator', () => {
  const legs = [
    leg({ signature: 'TX1', from: A, to: SUBJECT, usd: 10 }),
    leg({ signature: 'TX2', from: A, to: B, usd: 999 }),
    leg({ signature: 'TX3', from: B, to: A, usd: 999 }),
  ];
  const model = buildFinancialDashboard({ legs, wallet: SUBJECT });
  assert.equal(model.transfers.eligible, 1);
  assert.equal(model.populations.context, 2);
  assert.equal(model.incoming.totalUsd, 10, 'context value never enters a subject total');
});

// ── 2. self-transfers ──────────────────────────────────────
test('a priced self-transfer creates no relationship and no movement', () => {
  const model = buildFinancialDashboard({
    legs: [leg({ signature: 'SELF', from: SUBJECT, to: SUBJECT, usd: 60 })],
    wallet: SUBJECT,
  });
  assert.equal(model.received.usd, 0);
  assert.equal(model.sent.usd, 0);
  assert.equal(model.received.legs, 0);
  assert.equal(model.sent.legs, 0);
  assert.equal(model.counterparties.unique, 0, 'no external counterparty is invented');
  assert.equal(model.counterparties.both, 0, 'no bidirectional wallet is invented');
  assert.equal(model.incoming.rows.length, 0);
  assert.equal(model.outgoing.rows.length, 0);
  assert.equal(model.populations.self, 1, 'the activity stays observable');
});

test('an unpriced self-transfer is still not financial movement', () => {
  const model = buildFinancialDashboard({
    legs: [leg({ signature: 'SELF2', from: SUBJECT, to: SUBJECT, usd: null, priced: false })],
    wallet: SUBJECT,
  });
  assert.equal(model.transfers.eligible, 0);
  assert.equal(model.populations.self, 1);
  assert.equal(model.net, null, 'a self-transfer never yields a balanced net');
  assert.equal(model.direction.key, 'unavailable');
});

test('the route map also excludes a self-transfer from the subject sides', () => {
  const legs = [
    leg({ signature: 'SELF3', from: SUBJECT, to: SUBJECT, usd: 60 }),
    leg({ signature: 'MOVE', from: A, to: SUBJECT, usd: 25 }),
  ];
  const model = buildExplorerModel({
    legs, wallet: SUBJECT, labels: new Map(), filters: initialFilters({ includeChurn: true }),
    density: 'all', metric: 'usd', width: 900, height: 460,
  });
  const subject = model.view.nodes.find(node => node.subject);
  approx(subject.inUsd, 25, 'only the observed inbound transfer is drawn');
  approx(subject.outUsd, 0, 'a self-transfer is not an outflow');
  assert.equal(model.selfTransfers, 1);
  assert.equal(model.summary.selfTransfers, 1);
});

// ── 3. unique transaction counts ───────────────────────────
test('one transaction moving money both ways is one transaction', () => {
  const model = buildFinancialDashboard({
    legs: [
      leg({ signature: 'TXA', from: A, to: SUBJECT, usd: 100 }),
      leg({ signature: 'TXA', from: SUBJECT, to: A, usd: 40 }),
    ],
    wallet: SUBJECT,
  });
  const detail = walletDetail(model, A);
  assert.equal(detail.receivedLegs, 1);
  assert.equal(detail.sentLegs, 1);
  assert.equal(detail.legs, 2, 'transfer legs are counted independently');
  assert.equal(detail.signatures, 1, 'the transaction is counted once');
  assert.equal(detail.oneSided, false);
  assert.equal(model.counterparties.both, 1);
});

test('several assets inside one transaction stay one transaction', () => {
  const model = buildFinancialDashboard({
    legs: [
      leg({ signature: 'TXM', mint: 'mintSOL', symbol: 'SOL', usd: 50 }),
      leg({ signature: 'TXM', mint: 'mintUSDC', symbol: 'USDC', usd: 75 }),
    ],
    wallet: SUBJECT,
  });
  const detail = walletDetail(model, A);
  assert.equal(detail.legs, 2);
  assert.equal(detail.signatures, 1);
  assert.deepEqual(detail.tokens.sort(), ['SOL', 'USDC']);
});

test('identical transfers inside one transaction keep their own identity', () => {
  const model = buildFinancialDashboard({
    legs: [
      leg({ signature: 'TXID', hopIndex: 3, mint: 'same', usd: 10 }),
      leg({ signature: 'TXID', hopIndex: 7, mint: 'same', usd: 10 }),
    ],
    wallet: SUBJECT,
  });
  const detail = walletDetail(model, A);
  assert.equal(detail.legs, 2, 'two indexed transfers stay two legs');
  assert.equal(detail.signatures, 1);
});

test('repeated movements across several transactions count each transaction once', () => {
  const model = buildFinancialDashboard({
    legs: [
      leg({ signature: 'T1', from: A, to: SUBJECT, usd: 10 }),
      leg({ signature: 'T2', from: A, to: SUBJECT, usd: 10 }),
      leg({ signature: 'T3', from: SUBJECT, to: A, usd: 5 }),
    ],
    wallet: SUBJECT,
  });
  const detail = walletDetail(model, A);
  assert.equal(detail.signatures, 3);
  assert.equal(detail.legs, 3);
});

// ── 4. unknown value is never zero ─────────────────────────
test('absent financial input is unknown, not zero', () => {
  for (const absent of [null, undefined, '', '   ', true, false, 'abc', NaN, Infinity, {}, []]) {
    assert.equal(netOf(absent, 60), null, `${String(absent)} is not a financial amount`);
    assert.equal(netOf(60, absent), null);
  }
  assert.equal(netOf(0, 0), 0, 'a genuine zero stays a genuine zero');
  assert.equal(netOf(0, 60), 60, 'nothing arrived, so the whole movement left');
  assert.equal(netOf('40', '100'), 60, 'a numeric string is still a number');
});

test('an entirely unpriced population is unavailable, never balanced', () => {
  const model = buildFinancialDashboard({
    legs: [leg({ signature: 'U1', usd: null, priced: false })],
    wallet: SUBJECT,
  });
  assert.equal(model.net, null);
  assert.equal(model.direction.key, 'unavailable');
  assert.notEqual(model.direction.label, 'Balanced');
  assert.equal(model.coverage.state, 'none');
  assert.equal(model.netState, 'unknown');
});

test('priced on one side and unpriced on the other is a priced subtotal', () => {
  const model = buildFinancialDashboard({
    legs: [
      leg({ signature: 'P1', from: A, to: SUBJECT, usd: 100 }),
      leg({ signature: 'P2', from: SUBJECT, to: B, usd: null, priced: false }),
    ],
    wallet: SUBJECT,
  });
  assert.equal(model.coverage.state, 'partial');
  assert.equal(model.netState, 'subtotal', 'the net is disclosed as a priced subtotal');
  approx(model.net, -100, 'the computed net covers only the priced side');
  assert.equal(model.direction.key, 'inflow');
  assert.equal(model.sent.unpriced, 1);
});

test('no movement in one direction is a real zero, not an unknown', () => {
  const model = buildFinancialDashboard({
    legs: [leg({ signature: 'O1', from: SUBJECT, to: B, usd: 30 })],
    wallet: SUBJECT,
  });
  assert.equal(model.received.legs, 0);
  approx(model.net, 30, 'nothing arrived, so the whole movement left');
  assert.equal(model.direction.key, 'outflow');
  assert.equal(model.coverage.state, 'full');
});

// ── 5. no stablecoin peg ───────────────────────────────────
test('an unpriced stablecoin keeps no dollar value', () => {
  const row = { mint: 'USDCmint', symbol: 'USDC', amount: 500, confidence: 'unpriced', price_usd: null, value_usd: null };
  assert.equal(rowPrice(row), null, 'the peg is not a historical price');
  assert.equal(rowValue(row), null);
});

test('a priced stablecoin uses its own historical price point', () => {
  const row = { mint: 'USDCmint', symbol: 'USDC', amount: 500, confidence: 'exact', price_usd: 0.9998, value_usd: 499.9 };
  assert.equal(rowPrice(row), 0.9998);
  assert.equal(rowValue(row), 499.9);
});

test('a genuine zero-valued priced row stays zero', () => {
  const row = { confidence: 'exact', price_usd: 0, value_usd: 0 };
  assert.equal(rowPrice(row), 0);
  assert.equal(rowValue(row), 0);
});

test('no confirmed financial surface values a token from its peg', () => {
  const table = fs.readFileSync('src/components/trace/PricedTransfersTable.jsx', 'utf8');
  assert.ok(!/isStable/.test(table), 'the evidence table holds no stablecoin fallback');
  assert.ok(/rowPrice|rowValue/.test(table), 'it reads the guarded row figures');
});

// ── 6. net presentation ────────────────────────────────────
test('the headline states a direction and an absolute magnitude', () => {
  assert.equal(netHeadline(-18070000), 'Net inflow $18.07M');
  assert.equal(netHeadline(140760000), 'Net outflow $140.76M');
  assert.equal(netHeadline(0), 'Balanced $0.00');
  assert.equal(netHeadline(null), '\u2014');
  assert.equal(netMagnitude(-18070000), '$18.07M');
  assert.ok(!netHeadline(-18070000).includes('\u2212'), 'no minus sign beside a direction');
  assert.ok(!netHeadline(140760000).includes('+'), 'no plus sign beside a direction');
  assert.equal(netDirection(-5).net, -5, 'the signed value stays available internally');
});

// ── 7. one movement basis ──────────────────────────────────
test('adopting a new basis keeps the reader\'s own filters', () => {
  const filters = { ...initialFilters({ includeChurn: false }), search: 'HYUSD', minIndividual: 5000, asset: 'mint' };
  const next = withBasis(filters, true);
  assert.equal(next.churn, true);
  assert.equal(next.search, 'HYUSD');
  assert.equal(next.minIndividual, 5000);
  assert.equal(next.asset, 'mint');
  assert.equal(withBasis(next, true), next, 'the same basis is the same object, so nothing re-renders needlessly');
});

// ── 8. evidence identity ───────────────────────────────────
test('every wallet-specific evidence question has its own identity', () => {
  const one = walletEvidenceFilter({ address: A, label: 'A', transfers: 35, basis: 'churn-free' });
  const two = walletEvidenceFilter({ address: B, label: 'B', transfers: 2, basis: 'churn-free' });
  const other = walletEvidenceFilter({ address: A, label: 'A', transfers: 35, basis: 'all' });
  assert.notEqual(one.id, two.id, 'two wallets never share a cached page');
  assert.notEqual(one.id, other.id, 'two bases never share a cached page');
  assert.deepEqual(one.addresses, [A]);
  assert.equal(one.transfers, 35);
  assert.equal(walletEvidenceFilter({ address: '' }), null);
});

test('the evidence filter is served by the server on either side of a transfer', () => {
  const server = fs.readFileSync('src/lib/value-moved.server.js', 'utf8');
  assert.ok(/allowed\.has\(row\.from_address\) \|\| allowed\.has\(row\.to_address\)/.test(server),
    'a selected counterparty may be the sender or the recipient');
});

// ── 9. wallet focus request ────────────────────────────────
test('a timeline focus survives the module switch and is consumed once', () => {
  clearWalletFocus();
  const seen = [];
  const off = onWalletFocus(request => seen.push(request.address));
  requestWalletFocus(A, 'timeline');
  assert.deepEqual(seen, [A], 'a listener that already exists is told at once');
  off();
  // A module that mounts afterwards still receives the request, once.
  const late = [];
  const offLate = onWalletFocus(request => late.push(request.address));
  assert.deepEqual(late, [A], 'the pending request is handed to the first listener');
  offLate();
  clearWalletFocus();
  const after = [];
  const offAfter = onWalletFocus(request => after.push(request.address));
  assert.deepEqual(after, [], 'nothing stale is replayed');
  offAfter();
});

// ── 10. HYLO reconciliation ────────────────────────────────
const trace = fixture('hylo-trace.json');
const priced = fixture('hylo-priced.json');
const HYLO = trace.investigation.wallet;

const hylolegs = priced.map(row => ({
  signature: row.signature,
  hopIndex: row.hop_index,
  from: row.from_address,
  to: row.to_address,
  mint: row.mint,
  symbol: row.symbol,
  amount: row.amount,
  usd: row.confidence === 'unpriced' ? null : row.value_usd,
  priced: row.confidence !== 'unpriced',
  confidence: row.confidence,
  time: row.block_time,
  churn: !!row.churn,
}));

function reconcile(basis) {
  const dashboard = buildFinancialDashboard({ legs: hylolegs, wallet: HYLO, basis, topN: 5 });
  const map = buildExplorerModel({
    legs: hylolegs,
    wallet: HYLO,
    labels: new Map(),
    filters: initialFilters({ includeChurn: basis === 'all' }),
    density: 'all',
    metric: 'usd',
    width: 1200,
    height: 640,
    basisLabel: basis === 'all' ? 'All observed movements' : 'Round trips excluded',
  });
  const subject = map.view.nodes.find(node => node.subject);
  const row = {
    basis,
    inbound: dashboard.received.legs,
    outbound: dashboard.sent.legs,
    self: dashboard.populations.self,
    context: dashboard.populations.context,
    counterparties: dashboard.counterparties.unique,
    transactions: dashboard.transfers.transactions,
    priced: dashboard.transfers.priced,
    unpriced: dashboard.transfers.unpriced,
    received: dashboard.received.usd,
    sent: dashboard.sent.usd,
    signedNet: dashboard.net,
    displayed: `${dashboard.direction.label} ${netMagnitude(dashboard.net)}`,
    incomingTotal: dashboard.incoming.totalUsd,
    outgoingTotal: dashboard.outgoing.totalUsd,
    mapEligible: map.summary.legs,
    mapContextHidden: map.contextHidden,
    mapReceived: subject.inUsd,
    mapSent: subject.outUsd,
    mapNet: netOf(subject.inUsd, subject.outUsd),
  };
  return { dashboard, map, row };
}

for (const basis of ['churn-free', 'all']) {
  test(`HYLO reconciles dashboard and map under ${basis}`, () => {
    const { dashboard, map, row } = reconcile(basis);
    console.log(`HYLO ${basis}`, JSON.stringify(row, null, 1));

    // Populations agree: the subject's own movements are the map's direct scope,
    // and the third-party legs are the context the map holds back.
    assert.equal(row.inbound + row.outbound, row.mapEligible,
      'the subject population is exactly the map\'s direct population');
    assert.equal(row.context, row.mapContextHidden,
      'the context legs the dashboard excludes are the legs the map holds back');
    assert.equal(row.self, 0, 'no self-transfer is stored in this trace');

    // Value agrees to the cent.
    approx(row.received, row.mapReceived, 'subject received reconciles');
    approx(row.sent, row.mapSent, 'subject sent reconciles');
    approx(row.signedNet, row.mapNet, 'the signed net reconciles');

    // The rankings reconcile to their own directional totals.
    approx(row.incomingTotal, row.received, 'incoming ranking total equals received');
    approx(row.outgoingTotal, row.sent, 'outgoing ranking total equals sent');
    const shownIn = dashboard.incoming.shown.reduce((sum, item) => sum + item.usd, 0) + (dashboard.incoming.other?.usd ?? 0);
    const shownOut = dashboard.outgoing.shown.reduce((sum, item) => sum + item.usd, 0) + (dashboard.outgoing.other?.usd ?? 0);
    approx(shownIn, row.received, 'incoming shown plus Other reconciles');
    approx(shownOut, row.sent, 'outgoing shown plus Other reconciles');

    // Coverage is stated over the subject population only.
    assert.equal(row.priced + row.unpriced, row.inbound + row.outbound);
    assert.ok(row.unpriced > 0, 'this trace has unpriced subject legs');
    assert.equal(dashboard.coverage.state, 'partial');
    assert.equal(dashboard.netState, 'subtotal', 'a partially priced population states a priced subtotal');
  });
}

test('HYLO: the same basis produces the same eligible identities on both surfaces', () => {
  for (const basis of ['churn-free', 'all']) {
    const { dashboard, map } = reconcile(basis);
    const ids = new Set(map.legs.map(item => item.id));
    assert.equal(ids.size, map.legs.length, `${basis}: no leg is counted twice in the map population`);
    // The dashboard's eligible population is the subject's own movements and the
    // map's direct scope is the same set, leg for leg: the two surfaces are built
    // from one identity function, so a leg in one and not the other would mean a
    // ranking, a drawing and an evidence list had drifted apart.
    const dashIds = [...new Set(dashboard.legs.map(item => item.id))].sort();
    const mapIds = [...ids].sort();
    assert.deepEqual(dashIds, mapIds, `${basis}: dashboard and map hold the same eligible leg identities`);
  }
});

test('HYLO: changing the basis changes nothing that the fixture does not classify as churn', () => {
  // This fixture stores no churn flag, so both bases must agree exactly. The
  // check exists so a future churn classification cannot silently diverge.
  const free = reconcile('churn-free').row;
  const all = reconcile('all').row;
  assert.equal(free.inbound, all.inbound);
  assert.equal(free.outbound, all.outbound);
  approx(free.received, all.received, 'received is basis-independent here');
  approx(free.sent, all.sent, 'sent is basis-independent here');
});