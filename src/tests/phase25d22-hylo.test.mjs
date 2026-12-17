// Checkpoint 2.5D.2.2 — the HYLO trace, reconciled end to end.
//
// The production functions run against the stored HYLO trace and its stored
// priced legs, so the 38-request reconciliation below is the engine's own output
// and not a spreadsheet rebuilt beside it. The checks assert relationships that
// must hold for any trace (refunds never inflate settlements, refunds never
// precede their request, populations reconcile); the dollar figures are printed,
// never asserted against an external benchmark.
// Run with: node --test src/tests/phase25d22-hylo.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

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
    contents: `export * from '@/lib/bridge-hops';
export * from '@/lib/bridge-reconciliation';
export * from '@/lib/value-moved-analytics';
export * from '@/lib/transfer-identity';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const { bridgeHops, reconcileBridges, buildValueAnalytics } = m;

// Sanitized fixtures: no owner id, no account id, no credentials.
const fixture = name => JSON.parse(fs.readFileSync(path.join('src', 'tests', 'fixtures', name), 'utf8'));
const trace = fixture('hylo-trace.json');
const priced = fixture('hylo-priced.json');
const wallet = trace.investigation.wallet;
const view = { root: wallet, rows: trace.rows, pages: trace.pages, remaining: 0 };
const rows = priced.map(row => ({ ...row, direction: row.direction ?? m.directionOf(row, wallet) }));
const hops = bridgeHops(view);
const reconciled = reconcileBridges({ hops, rows, wallet });
const outbound = reconciled.requests.filter(request => request.direction === 'out');

const utc = seconds => (seconds ? new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 19) : '');
const usd = value => (typeof value === 'number' ? value.toFixed(2) : '');

await test('the HYLO trace reconciles to one request per detected exit', () => {
  assert.equal(outbound.length, 38, 'the stored trace yields 38 outbound bridge requests');
  assert.equal(reconciled.metrics.uniqueRequests, outbound.length, 'every request is counted once');
  // No incident-specific exception: a request is recognised from the program the
  // transaction invoked and the leg it moved. Nothing here keys on a signature or
  // an address, so a second Mayan deposit is classified the same way.
  assert.ok(outbound.some(request => request.bridgeId === 'mayan'), 'the Mayan exit is recognised from its own transaction');
  assert.ok(outbound.every(request => request.legLocators.length > 0), 'every request carries the priced leg it moved');
  const byBridge = outbound.reduce((counts, request) => {
    counts[request.bridgeId] = (counts[request.bridgeId] ?? 0) + 1;
    return counts;
  }, {});
  console.log(`\nHYLO reconciliation — ${outbound.length} requests · ${Object.entries(byBridge).map(([id, n]) => `${n} ${id}`).join(', ')}`);
  console.log(`initiated ${usd(reconciled.metrics.outboundUsd)} · verified refunds ${usd(reconciled.metrics.outboundRefundedUsd)} · confirmed net ${usd(reconciled.metrics.outboundNetUsd)} · settled ${reconciled.metrics.verifiedSettlements}`);
  console.log(`refund confidence — verified ${reconciled.metrics.verifiedRefunds} · corroborated ${reconciled.metrics.corroboratedRefunds} · possible ${reconciled.metrics.possibleRefunds} · ambiguous ${reconciled.metrics.ambiguousRefunds} · unconfirmed value ${usd(reconciled.metrics.corroboratedRefundUsd + reconciled.metrics.possibleRefundUsd)} · net if confirmed ${usd(reconciled.metrics.netOutstandingAssumingPossibleUsd)}`);
  // Every figure per asset: quantities of two assets are never summed.
  const funding = outbound.reduce((map, request) => {
    const key = request.funding?.assetKey ?? '';
    if (key) map[key] = (map[key] ?? 0) + (request.funding?.amount ?? 0);
    return map;
  }, {});
  console.log('funding volume by asset', Object.entries(funding).map(([key, value]) => `${value.toFixed(9)} ${key === 'SOL' ? 'SOL' : key.slice(0, 6)}`).join(' · '));
  console.log('deposit volume by asset', reconciled.metrics.byAsset.map(entry => `${entry.initiated} ${entry.assetKey === 'SOL' ? 'SOL' : entry.assetKey.slice(0, 6)}`).join(' · '));
  console.log('refunds by asset', reconciled.metrics.byAsset.map(entry => `${entry.refunded} ${entry.assetKey === 'SOL' ? 'SOL' : entry.assetKey.slice(0, 6)}`).join(' · '));
  console.log('net outstanding by asset', reconciled.metrics.byAsset.map(entry => `${entry.netOutstanding} ${entry.assetKey === 'SOL' ? 'SOL' : entry.assetKey.slice(0, 6)}`).join(' · '));
  const states = reconciled.requests.reduce((map, request) => { map[request.state] = (map[request.state] ?? 0) + 1; return map; }, {});
  console.log('states', JSON.stringify(states), '· verified settled usd', reconciled.metrics.settledUsd, '· probable usd', reconciled.metrics.probableUsd, '· unresolved usd', reconciled.metrics.unresolvedUsd);
  for (const request of outbound) {
    const leg = rows.find(row => request.legLocators.includes(m.transferLocator(row)));
    console.log([utc(request.time), request.signature, request.bridgeName, `${leg?.amount ?? ''} ${leg?.symbol ?? ''}`.trim(), `${usd(request.initiatedUsd)}${request.refundedUsd ? ` −${usd(request.refundedUsd)}` : ''}`, request.state, request.directionEvidence].join(' | '));
  }
});

await test('a refunded request is never counted as a verified settlement', () => {
  for (const request of reconciled.requests) {
    // Full or partial is decided inside one asset's quantities, and a request
    // whose deposit asset could not be established stays unresolved.
    if (!request.deposit) {
      assert.equal(request.state, 'unresolved');
      assert.equal(request.refundedQuantity, 0);
      continue;
    }
    assert.ok(request.refundedQuantity <= request.deposit.amount + 1e-9, `${request.signature} refunds no more than it deposited`);
    if (request.refundedQuantity > 0) {
      assert.equal(request.settledUsd, 0, `${request.signature} is refunded, so it settles nothing`);
      assert.notEqual(request.state, 'settled');
    }
    assert.ok(Math.abs(request.netOutstandingQuantity - Math.max(0, request.deposit.amount - request.refundedQuantity)) <= 1e-9,
      `${request.signature} nets its verified refund`);
  }
  // Settled and refunded value are separate populations, so their sum can never
  // exceed what was initiated.
  assert.ok(reconciled.metrics.settledUsd + reconciled.metrics.refundedUsd <= reconciled.metrics.initiatedUsd + 0.01);
  const refunded = reconciled.requests.filter(request => request.refundedUsd > 0);
  console.log(`refunded requests: ${refunded.map(request => `${utc(request.time)} ${usd(request.refundedUsd)}`).join(', ') || 'none'}`);
});

await test('a refund arrives after the request it returns', () => {
  const arrivals = new Map(rows.filter(row => row.direction === 'in').map(row => [m.transferLocator(row), row]));
  for (const request of reconciled.requests) {
    for (const locator of request.refundLegLocators) {
      const leg = arrivals.get(locator);
      assert.ok(leg, 'the refund leg exists among the stored arrivals');
      assert.ok((leg.block_time ?? 0) >= (request.time ?? 0), 'the refund is not earlier than its initiation');
    }
  }
});

await test('subject-only and transaction-context populations reconcile', () => {
  const analytics = buildValueAnalytics({
    rows, wallet, labelFor: () => null, bridgeNameFor: () => null, hops,
  });
  const totals = analytics.totals;
  // Every priced leg is either a subject leg or a third-party leg; the
  // transaction-wide figure is their sum, so the two populations can never
  // disagree with the total they belong to.
  assert.ok(Math.abs((totals.subjectGrossUsd + totals.thirdPartyUsd) - totals.transactionGrossUsd) <= 0.02,
    'subject legs plus third-party legs equal the transaction-wide figure');
  // Classified outbound value is net of verified refunds, never the gross deposit.
  assert.ok(totals.exitedBridgesUsd <= totals.subjectGrossUsd + 0.01, 'bridge exits are a part of what the subject moved');
  console.log(`subject gross ${usd(totals.subjectGrossUsd)} · third-party ${usd(totals.thirdPartyUsd)} · transaction gross ${usd(totals.transactionGrossUsd)}`);
  console.log(`bridge exits net of refunds ${usd(totals.exitedBridgesUsd)} · ${totals.exitedBridgeCount} bridge legs`);
});