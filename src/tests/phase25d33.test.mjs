// Phase 2.5D.3.3.1 — the financial dashboard selector and the signed direction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFinancialDashboard, walletDetail, BASIS_OPTIONS } from '../lib/financial-dashboard.js';
import { netOf, netDirection, signedCompact } from '../lib/net-direction.js';

const W = 'SuBjEcTwAlLeT111111111111111111111111111111';

const leg = (index, from, to, usd, extra = {}) => ({
  signature: `s${index}`, hopIndex: 0, mint: 'SOL', symbol: 'SOL', amount: 1,
  from, to, usd, priced: usd != null, confidence: usd == null ? 'unpriced' : 'exact',
  time: 1000 + index, ...extra,
});

const build = (legs, options = {}) => buildFinancialDashboard({
  legs, wallet: W, labels: new Map(), basis: 'churn-free', topN: 5, ...options,
});

const near = (actual, expected, tolerance = 1e-6) => Math.abs(actual - expected) <= tolerance;

// ── signed direction ─────────────────────────────────────
await test('a positive net movement is a net outflow', () => {
  const direction = netDirection(netOf(100, 140));
  assert.equal(direction.key, 'outflow');
  assert.equal(direction.label, 'Net outflow');
  assert.equal(netOf(100, 140), 40);
});

await test('a negative net movement is a net inflow', () => {
  const direction = netDirection(netOf(165_130_000, 147_060_000));
  assert.equal(direction.key, 'inflow');
  assert.equal(direction.label, 'Net inflow');
  assert.ok(direction.net < 0, 'outflow minus inflow stays signed');
  assert.ok(signedCompact(direction.net).startsWith('\u2212$'), signedCompact(direction.net));
});

await test('equal movement is balanced, unknown is unavailable', () => {
  assert.equal(netDirection(netOf(50, 50)).key, 'balanced');
  assert.equal(netDirection(netOf(50, 50)).label, 'Balanced');
  assert.equal(netDirection(null).key, 'unavailable');
  assert.equal(signedCompact(null), '\u2014');
  assert.equal(netOf(undefined, 10), null);
});

await test('the dashboard states the direction of its own figures', () => {
  const model = build([leg(1, 'P', W, 165), leg(2, W, 'R', 147)]);
  assert.equal(model.direction.key, 'inflow');
  assert.equal(model.direction.label, 'Net inflow');
  assert.ok(near(model.net, -18));
  const outward = build([leg(1, 'P', W, 100), leg(2, W, 'R', 180)]);
  assert.equal(outward.direction.key, 'outflow');
});

// ── movement basis ───────────────────────────────────────
await test('round-trip legs are excluded by default and included on request', () => {
  const legs = [leg(1, 'P', W, 100), leg(2, W, 'P', 100, { churn: true }), leg(3, W, 'R', 40)];
  const excluded = build(legs);
  const included = build(legs, { basis: 'all' });
  assert.equal(excluded.basis, 'churn-free');
  assert.equal(excluded.legs.length, 2);
  assert.equal(included.legs.length, 3);
  assert.ok(near(excluded.sent.usd, 40));
  assert.ok(near(included.sent.usd, 140));
  assert.equal(BASIS_OPTIONS.length, 2);
});

// ── rankings reconcile ───────────────────────────────────
await test('the incoming ranking plus Other equals received', () => {
  const legs = [1, 2, 3, 4, 5, 6, 7].map(index => leg(index, `P${index}`, W, 10 * index));
  const model = build(legs);
  const shown = model.incoming.shown.reduce((sum, row) => sum + row.usd, 0);
  const other = model.incoming.other?.usd ?? 0;
  assert.ok(near(shown + other, model.received.usd), `${shown} + ${other} against ${model.received.usd}`);
  assert.equal(model.incoming.other.wallets, 2);
});

await test('the outgoing ranking plus Other equals sent', () => {
  const legs = [1, 2, 3, 4, 5, 6].map(index => leg(index, W, `R${index}`, 5 * index));
  const model = build(legs);
  const shown = model.outgoing.shown.reduce((sum, row) => sum + row.usd, 0);
  const other = model.outgoing.other?.usd ?? 0;
  assert.ok(near(shown + other, model.sent.usd));
  assert.equal(model.outgoing.other.wallets, 1);
});

await test('a change in ranking density never changes a financial total', () => {
  const legs = [1, 2, 3, 4, 5, 6, 7, 8].map(index => leg(index, `P${index}`, W, 10 * index));
  const tight = build(legs, { topN: 2 });
  const wide = build(legs, { topN: 8 });
  assert.ok(near(tight.received.usd, wide.received.usd));
  assert.ok(near(tight.sent.usd, wide.sent.usd));
  assert.equal(tight.transfers.eligible, wide.transfers.eligible);
  assert.equal(tight.counterparties.unique, wide.counterparties.unique);
  assert.equal(wide.incoming.other, null);
});

await test('shares use the directional denominator', () => {
  const model = build([leg(1, 'A', W, 75), leg(2, 'B', W, 25), leg(3, W, 'C', 40)]);
  const a = model.incoming.rows.find(row => row.address === 'A');
  const c = model.outgoing.rows.find(row => row.address === 'C');
  assert.ok(near(a.share, 0.75));
  assert.ok(near(c.share, 1));
  assert.equal(model.outgoing.rows.length, 1);
});

await test('unique counterparties are counted once across both directions', () => {
  const model = build([leg(1, 'P', W, 10), leg(2, W, 'P', 4), leg(3, 'Q', W, 3)]);
  assert.equal(model.counterparties.unique, 2);
  assert.equal(model.counterparties.incoming, 2);
  assert.equal(model.counterparties.outgoing, 1);
  assert.equal(model.counterparties.both, 1);
});

// ── selection ────────────────────────────────────────────
await test('a bidirectional counterparty is one address with two directional figures', () => {
  const model = build([leg(1, 'P', W, 101.05), leg(2, W, 'P', 100.84), leg(3, W, 'P', 0.01)]);
  const detail = walletDetail(model, 'P');
  assert.ok(near(detail.receivedUsd, 101.05));
  assert.ok(near(detail.sentUsd, 100.85));
  assert.equal(detail.receivedLegs, 1);
  assert.equal(detail.sentLegs, 2);
  assert.equal(detail.oneSided, false);
  assert.equal(detail.direction.key, 'inflow', 'sent minus received is negative');
});

await test('a one-sided counterparty says so instead of implying zero', () => {
  const model = build([leg(1, 'P', W, 10), leg(2, W, 'R', 5)]);
  const detail = walletDetail(model, 'P');
  assert.equal(detail.oneSided, true);
  assert.equal(detail.sentUsd, 0);
  assert.equal(detail.outgoing, null, 'no outgoing row exists at all');
});

await test('a selection never changes the financial totals', () => {
  const legs = [leg(1, 'P', W, 10), leg(2, W, 'P', 4)];
  const model = build(legs);
  const before = { received: model.received.usd, sent: model.sent.usd, eligible: model.transfers.eligible };
  walletDetail(model, 'P');
  assert.deepEqual({ received: model.received.usd, sent: model.sent.usd, eligible: model.transfers.eligible }, before);
});

await test('a selected wallet grouped into Other is still reachable and reconciled', () => {
  const legs = [1, 2, 3, 4, 5, 6].map(index => leg(index, `P${index}`, W, 10 * index));
  const model = build(legs);
  const other = model.incoming.other;
  assert.ok(other.wallets > 0);
  const detail = walletDetail(model, other.rows[0].address);
  assert.ok(detail, 'the grouped wallet resolves to a row');
  assert.ok(near(detail.receivedUsd, other.rows[0].usd));
  assert.ok(other.usd >= detail.receivedUsd);
});

// ── pricing coverage and zero ────────────────────────────
await test('the priced denominator describes the selected population', () => {
  const model = build([leg(1, 'P', W, 10), leg(2, 'Q', W, null), leg(3, W, 'R', 5)]);
  assert.equal(model.transfers.eligible, 3);
  assert.equal(model.transfers.priced, 2);
  assert.equal(model.transfers.unpriced, 1);
});

await test('an unpriced population is ranked by count, never valued at zero', () => {
  const model = build([leg(1, 'P', W, null), leg(2, 'P', W, null), leg(3, 'Q', W, null), leg(4, W, 'R', null)]);
  assert.equal(model.transfers.priced, 0);
  assert.ok(near(model.received.usd, 0));
  assert.equal(model.incoming.rows[0].address, 'P');
  assert.equal(model.incoming.rows[0].legs, 2);
  assert.equal(model.incoming.rows[0].share, null, 'no share is inferred without pricing');
});

await test('a genuine zero is priced, an unpriced leg is not', () => {
  const model = build([leg(1, 'P', W, 0), leg(2, 'Q', W, null)]);
  const zero = model.incoming.rows.find(row => row.address === 'P');
  const unknown = model.incoming.rows.find(row => row.address === 'Q');
  assert.equal(zero.pricedLegs, 1);
  assert.equal(zero.unpricedLegs, 0);
  assert.equal(unknown.pricedLegs, 0);
  assert.equal(unknown.unpricedLegs, 1);
  assert.equal(model.transfers.priced, 1);
});

await test('identical transfer identities are counted once', () => {
  const row = leg(1, 'P', W, 100);
  const model = build([row, { ...row }, { ...row }]);
  assert.equal(model.transfers.eligible, 1);
  assert.ok(near(model.received.usd, 100));
  assert.equal(model.incoming.rows.length, 1);
});

await test('the window follows the selected population', () => {
  const model = build([leg(1, 'P', W, 10, { time: 500 }), leg(2, W, 'R', 4, { time: 900 })]);
  assert.equal(model.window.from, 500);
  assert.equal(model.window.to, 900);
});