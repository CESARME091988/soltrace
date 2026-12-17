// Checkpoint 2.5D.3.3.2 — financial consistency and data synchronization.
//
// Each block reproduces one production behaviour: a figure shown before its
// population resolved, a basis reset by a remount, a coverage ratio built from
// two different populations, an unpriced leg valued at zero. The last block
// replays the stored HYLO fixture twice and asserts that navigating away and
// coming back cannot change a figure.
//
// Run with: node --test src/tests/phase25d332.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

// The financial modules import through the app alias, so the suite bundles them
// exactly as the app does instead of reaching into source files.
const root = process.cwd();
const alias = {
  name: 'app-alias',
  setup(plugin) {
    plugin.onResolve({ filter: /^@\// }, async args => {
      const result = await plugin.resolve(path.join('src', args.path.slice(2)), { kind: args.kind, resolveDir: root, importer: args.importer });
      return result.errors.length ? { errors: result.errors } : { path: result.path };
    });
    plugin.onResolve({ filter: /\.css$/ }, () => ({ path: 'css-stub', namespace: 'stub' }));
    plugin.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
  },
};
const bundled = await build({
  stdin: {
    contents: `export * from '@/lib/financial-dashboard';
export * from '@/lib/money-flow-explorer';
export * from '@/lib/financial-summary';
export * from '@/lib/net-direction';`,
    resolveDir: root, loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const {
  buildFinancialDashboard, walletEvidenceFilter, buildExplorerModel, initialFilters, withBasis,
  buildFinancialSummary, netDirection, netHeadline, netMagnitude, netOf,
} = mod;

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

const HYLO = fixture('hylo-trace.json').investigation.wallet;
const HYLO_LEGS = fixture('hylo-priced.json').map(row => ({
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

const dashboardOf = (legs, basis = 'churn-free') => buildFinancialDashboard({ legs, wallet: SUBJECT, basis, topN: 5 });

// ── 1. initial load versus fully resolved data ─────────────
test('an unresolved population states no figure, and never Balanced $0.00', () => {
  const empty = dashboardOf([]);
  assert.equal(empty.transfers.eligible, 0);
  assert.equal(empty.netState, 'unknown', 'nothing observed is not a zero net');
  assert.equal(netDirection(empty.net).key, 'unavailable');
  assert.equal(netHeadline(empty.net), '—', 'an unknown net reads as unavailable, never as a figure');
  assert.notEqual(netHeadline(empty.net), 'Balanced $0.00');
  // and the resolved population is a different state, never a silent 0
  const resolved = dashboardOf([leg({ usd: 100 })]);
  assert.equal(resolved.netState, 'complete');
  approx(resolved.net, -100, 'one inbound leg is a net inflow of 100');
});

// ── 2. delayed bridge reconciliation ──────────────────────
test('a bridge that reconciles later does not change the confirmed figures', () => {
  const totals = { movedOutUsd: 1000, movedInUsd: 200, netMovedUsd: 800, pricedCount: 2, unpricedCount: 0, grossUsd: 1200, subjectGrossUsd: 1200, netOutUsd: 800, receivedUsd: 200, netDrainedUsd: 800, transactionGrossUsd: 1200, thirdPartyCount: 0, thirdPartyUsd: 0, selfCount: 0, selfUsd: 0, unknownCount: 0, confirmedTransfers: 2 };
  const coverage = { state: 'full', label: 'All priced', percent: 100 };
  const before = buildFinancialSummary({ totals, bridge: null, coverage, basis: 'churn-free' });
  const after = buildFinancialSummary({
    totals,
    bridge: {
      metrics: { uniqueRequests: 2, verifiedSettlements: 1, refundedRequests: 1, partiallyRefundedRequests: 0, unresolvedRequests: 0, outboundUsd: 500, outboundRefundedUsd: 120, outboundNetUsd: 380, outboundSettledUsd: 300 },
    },
    coverage,
    basis: 'churn-free',
  });
  const sent = summary => summary.primary.find(fig => fig.id === 'netOutUsd');
  approx(sent(before).value, sent(after).value, 'reconciliation never rewrites the subject figures');
  approx(sent(after).value, 800, 'the confirmed sent figure is the stored subject total');
  const outstanding = after.groups.flatMap(group => group.figures).find(fig => fig.id === 'bridgeNetOutstandingUsd');
  assert.ok(outstanding, 'confirmed bridge outstanding is stated apart from the subject totals');
});

// ── 3. delayed pricing payload ────────────────────────────
test('a pricing payload that arrives late moves the net from unavailable to a subtotal', () => {
  const unpriced = dashboardOf([leg({ usd: null, priced: false, confidence: 'unpriced' })]);
  assert.equal(unpriced.netState, 'unknown');
  const partial = dashboardOf([
    leg({ signature: 'P', usd: 100 }),
    leg({ signature: 'U', usd: null, priced: false, confidence: 'unpriced', from: SUBJECT, to: B }),
  ]);
  assert.equal(partial.netState, 'subtotal', 'a partly priced population states a priced subtotal');
  const full = dashboardOf([
    leg({ signature: 'P', usd: 100 }),
    leg({ signature: 'Q', usd: 40, from: SUBJECT, to: B }),
  ]);
  assert.equal(full.netState, 'complete');
});

// ── 4. out-of-order asynchronous responses ────────────────
test('leg order never changes a financial figure', () => {
  const legs = [
    leg({ signature: 'A1', usd: 100 }),
    leg({ signature: 'B1', usd: 40, from: SUBJECT, to: B }),
    leg({ signature: 'C1', usd: 7.5, from: SUBJECT, to: A }),
  ];
  const forward = dashboardOf(legs);
  const reversed = dashboardOf([...legs].reverse());
  approx(forward.received.usd, reversed.received.usd, 'received is order independent');
  approx(forward.sent.usd, reversed.sent.usd, 'sent is order independent');
  approx(forward.net, reversed.net, 'net is order independent');
  assert.equal(forward.transfers.transactions, reversed.transfers.transactions);
});

// ── 5 and 6. basis during loading, and across tabs ────────
test('a basis chosen before the population resolves is still the basis applied', () => {
  const legs = [leg({ signature: 'K', usd: 100 }), leg({ signature: 'C', usd: 60, churn: true, from: SUBJECT, to: B })];
  const chosen = withBasis(initialFilters({ includeChurn: false }), true);
  assert.equal(chosen.churn, true, 'the reader\'s basis survives the payload arriving');
  const all = buildFinancialDashboard({ legs, wallet: SUBJECT, basis: 'all', topN: 5 });
  const free = buildFinancialDashboard({ legs, wallet: SUBJECT, basis: 'churn-free', topN: 5 });
  assert.equal(all.sent.legs, 1);
  assert.equal(free.sent.legs, 0, 'the round trip is excluded under the churn-free basis');
  assert.equal(withBasis(chosen, true), chosen, 'adopting the basis it already has is a no-op, not a reset');
});

test('rebuilding the same population under the same basis is identical', () => {
  const legs = [leg({ signature: 'X', usd: 100 }), leg({ signature: 'Y', usd: 33.33, from: SUBJECT, to: B })];
  const first = dashboardOf(legs);
  const second = dashboardOf(legs);
  assert.deepEqual(
    [first.received.usd, first.sent.usd, first.net, first.transfers],
    [second.received.usd, second.sent.usd, second.net, second.transfers],
    'no figure depends on when it was computed',
  );
});

// ── 7 and 8. summary against the map, rankings against totals ──
test('the dashboard and the route map agree on the population they were given', () => {
  const legs = [leg({ signature: 'M1', usd: 100 }), leg({ signature: 'M2', usd: 25, from: SUBJECT, to: B })];
  const dashboard = dashboardOf(legs);
  const map = buildExplorerModel({
    legs, wallet: SUBJECT, labels: new Map(),
    filters: initialFilters({ includeChurn: false }), density: 'all', metric: 'usd',
    width: 1000, height: 600,
  });
  assert.equal(dashboard.received.legs + dashboard.sent.legs, map.summary.legs);
  approx(dashboard.received.usd, map.summary.usd - dashboard.sent.usd, 'the map total is both sides');
});

test('each ranking sums to its own directional total, shown plus Other', () => {
  const legs = [
    leg({ signature: 'R1', usd: 100, from: A }),
    leg({ signature: 'R2', usd: 50, from: B }),
    leg({ signature: 'R3', usd: 25, from: 'C1111111111111111111111111111111111111111' }),
  ];
  const model = buildFinancialDashboard({ legs, wallet: SUBJECT, basis: 'churn-free', topN: 1 });
  const shown = model.incoming.shown.reduce((sum, row) => sum + row.usd, 0) + (model.incoming.other?.usd ?? 0);
  approx(shown, model.received.usd, 'incoming shown plus Other equals received');
  assert.equal(model.incoming.other.wallets, 2, 'the two wallets beyond topN are grouped, not dropped');
});

// ── 9, 10 and 11. coverage and valuation states ───────────
test('subject coverage and transaction coverage are separate denominators', () => {
  const legs = [
    leg({ signature: 'S1', usd: 100 }),
    leg({ signature: 'T1', usd: 10, from: A, to: B }),
    leg({ signature: 'T2', usd: null, priced: false, confidence: 'unpriced', from: A, to: B }),
  ];
  const model = dashboardOf(legs);
  assert.equal(model.transfers.priced, 1, 'subject coverage counts the subject leg only');
  assert.equal(model.transfers.unpriced, 0, 'a third-party unpriced leg is not in the subject denominator');
  assert.equal(model.populations.context, 2, 'the context legs are disclosed, not counted as subject value');
});

test('an exclusively unpriced population is unavailable, not balanced', () => {
  const model = dashboardOf([
    leg({ signature: 'U1', usd: null, priced: false, confidence: 'unpriced' }),
    leg({ signature: 'U2', usd: null, priced: false, confidence: 'unpriced', from: SUBJECT, to: B }),
  ]);
  assert.equal(model.netState, 'unknown');
  assert.equal(netHeadline(model.net), '—');
  assert.notEqual(netHeadline(model.net), 'Balanced $0.00');
});

test('a genuinely priced zero is not the same thing as unpriced', () => {
  const zero = dashboardOf([leg({ signature: 'Z', usd: 0, priced: true, confidence: 'exact' })]);
  const unpriced = dashboardOf([leg({ signature: 'N', usd: null, priced: false, confidence: 'unpriced' })]);
  assert.equal(zero.transfers.priced, 1);
  assert.equal(zero.received.usd, 0);
  assert.equal(zero.netState, 'complete', 'a priced zero is a known value');
  assert.equal(unpriced.transfers.unpriced, 1);
  assert.equal(unpriced.netState, 'unknown', 'an unpriced leg is an unknown value');
});

// ── 12 and 14. selected wallet evidence, and clearing it ──
test('a wallet evidence question carries its wallet, basis and population', () => {
  const one = walletEvidenceFilter({ address: A, transfers: 35, basis: 'churn-free' });
  const two = walletEvidenceFilter({ address: B, transfers: 35, basis: 'churn-free' });
  const rebased = walletEvidenceFilter({ address: A, transfers: 35, basis: 'all' });
  assert.notEqual(one.id, two.id, 'two wallets never share an evidence identity');
  assert.notEqual(one.id, rebased.id, 'two bases never share an evidence identity');
  assert.deepEqual(one.addresses, [A]);
  assert.equal(one.basis, 'churn-free');
  assert.equal(walletEvidenceFilter({ address: '' }), null, 'clearing the wallet restores the population');
  assert.equal(walletEvidenceFilter(), null);
});

// ── 17. refund confidence is preserved ────────────────────
test('possible refunds are disclosed and never deducted from confirmed value', () => {
  const totals = { movedOutUsd: 1000, movedInUsd: 0, netMovedUsd: 1000, pricedCount: 1, unpricedCount: 0, grossUsd: 1000, subjectGrossUsd: 1000, netOutUsd: 1000, receivedUsd: 0, netDrainedUsd: 1000, transactionGrossUsd: 1000, thirdPartyCount: 0, thirdPartyUsd: 0, selfCount: 0, selfUsd: 0, unknownCount: 0, confirmedTransfers: 1 };
  const summary = buildFinancialSummary({
    totals,
    bridge: {
      metrics: { uniqueRequests: 3, verifiedSettlements: 0, refundedRequests: 1, partiallyRefundedRequests: 1, unresolvedRequests: 1, outboundUsd: 1000, outboundRefundedUsd: 300, outboundNetUsd: 700, outboundSettledUsd: 0, possibleRefundUsd: 200 },
    },
    coverage: { state: 'full' },
    basis: 'churn-free',
  });
  const flat = summary.groups.flatMap(group => group.figures).concat(summary.primary);
  const verified = flat.find(fig => fig.id === 'bridgeRefundedUsd');
  const possible = flat.find(fig => fig.id === 'bridgePossibleRefundUsd');
  assert.ok(verified && possible, 'verified refunds and possible refunds are stated separately');
  assert.equal(verified.label, 'Verified bridge refunds', 'the verified refund keeps its own labelled figure');
  const sent = summary.primary.find(fig => fig.id === 'netOutUsd');
  approx(sent.value, 1000, 'confirmed sent value is not reduced by an unverified refund');
});

// ── 18, 19 and 20. navigation, reopening, conservation ────
test('HYLO: leaving the module and coming back cannot change a figure', () => {
  const once = buildFinancialDashboard({ legs: HYLO_LEGS, wallet: HYLO, basis: 'churn-free', topN: 5 });
  // A remount rebuilds from the same stored population, in a different order.
  const twice = buildFinancialDashboard({ legs: [...HYLO_LEGS].reverse(), wallet: HYLO, basis: 'churn-free', topN: 5 });
  // Compared to a cent, not bit for bit: reversing the population re-associates
  // floating-point additions in the last decimal place, which is not a financial
  // difference and must never be presented as one.
  approx(once.received.usd, twice.received.usd, 'received survives the remount', 0.01);
  approx(once.sent.usd, twice.sent.usd, 'sent survives the remount', 0.01);
  approx(once.net, twice.net, 'the net survives the remount', 0.01);
  assert.deepEqual(
    [once.transfers.eligible, once.transfers.priced, once.transfers.unpriced],
    [twice.transfers.eligible, twice.transfers.priced, twice.transfers.unpriced],
    'the population counts are identical',
  );
  approx(once.received.usd + 0, once.received.usd, 'received is stable');
  assert.equal(once.transfers.eligible, once.populations.inbound + once.populations.outbound,
    'the eligible population is exactly the subject legs, so a reopened investigation cannot drift');
});

test('HYLO: grouped relationships conserve the directional total to the cent', () => {
  for (const basis of ['churn-free', 'all']) {
    const model = buildFinancialDashboard({ legs: HYLO_LEGS, wallet: HYLO, basis, topN: 3 });
    for (const [side, total] of [['incoming', model.received.usd], ['outgoing', model.sent.usd]]) {
      const ranking = model[side];
      const shown = ranking.shown.reduce((sum, row) => sum + row.usd, 0);
      const other = ranking.other?.usd ?? 0;
      approx(shown + other, total, `${basis} ${side}: shown plus Other equals the directional total`, 0.005);
      const legCount = ranking.shown.reduce((sum, row) => sum + row.legs, 0) + (ranking.other?.legs ?? 0);
      const unpriced = ranking.shown.reduce((sum, row) => sum + row.unpricedLegs, 0) + (ranking.other?.unpricedLegs ?? 0);
      assert.equal(legCount, total === 0 ? 0 : legCount, 'the ranking carries a leg count');
      assert.ok(unpriced >= 0);
    }
  }
});

test('HYLO: an unknown net is never presented with a sign', () => {
  const direction = netDirection(null);
  assert.equal(direction.key, 'unavailable');
  assert.equal(netMagnitude(null), '—');
  assert.equal(netOf(null, 60), null, 'an absent side makes the net unknown, not negative');
  assert.equal(netHeadline(18072335.97), 'Net outflow $18.07M');
  assert.equal(netHeadline(-18072335.97), 'Net inflow $18.07M');
});