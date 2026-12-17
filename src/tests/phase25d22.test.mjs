// Checkpoint 2.5D.2.2 — executable bridge, refund and budget behaviour.
//
// These checks call the production functions with controlled fixtures and
// validate their outputs. Source-pattern checks alone never prove a financial
// result, so every assertion here is on a computed value.
// Run with: node --test src/tests/phase25d22.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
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
export * from '@/lib/value-moved-analytics';
export * from '@/lib/bridge-reconciliation';
export * from '@/lib/investigation-progress';
export * from '@/lib/bridges';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const { bridgeHops, outboundHops, inboundHops, unresolvedHops } = m;
const { buildValueAnalytics } = m;
const { reconcileBridges } = m;
const { canRetrieve, newTraceJob } = m;

const SUBJECT = 'SubjectWa11et1111111111111111111111111111111';
const ORDER = 'OrderAccount111111111111111111111111111111111';
const OTHER = 'OtherAccount111111111111111111111111111111111';
const SOL = 'SOL';
const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const MAYAN = 'mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny';
const WORMHOLE_TOKEN_BRIDGE = 'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb';
const RELAY = '99vQwtBwYtrqqD9YSXbdum3KBdxPAVxYTaQ3cfnJSrN2';

const solUnits = value => BigInt(Math.round(value * 1e9)).toString();
const tokenUnits = (value, decimals) => BigInt(Math.round(value * 10 ** decimals)).toString();

// One retrieved transaction in the shape the trace stores.
const tx = (o = {}) => ({
  sig: 'sig1', time: 1_000, programs: [RELAY], failed: false, orders: [],
  deltas: { sol: solUnits(-10), solDecimals: 9, tokens: [] },
  transfers: [{ a: SUBJECT, b: ORDER, token: SOL, units: solUnits(10), decimals: 9 }],
  ...o,
});

// One priced transfer leg in the shape the engine stores.
const leg = (o = {}) => ({
  signature: 'sig1', hop_index: 0, mint: SOL, symbol: 'SOL', amount: 10,
  units: solUnits(10), value_usd: 1000, confidence: 'exact', source: 'coin_history',
  from_address: SUBJECT, to_address: ORDER, block_time: 1_000, ...o,
});

const analyticsOf = (hops, rows) => buildValueAnalytics({
  rows, wallet: SUBJECT, labelFor: () => null, bridgeNameFor: () => null, hops,
});

await test('a bridge deposit to an unlabelled account is classified as a bridge initiation', () => {
  const hops = bridgeHops({ root: SUBJECT, rows: [tx()] }, { hidden: new Set() });
  assert.equal(hops.length, 1);
  assert.equal(hops[0].direction, 'out');
  const totals = analyticsOf(hops, [leg()]).totals;
  assert.equal(totals.bridgeInitiatedUsd, 1000);
  assert.equal(totals.exitedBridgesUsd, 1000);
  assert.equal(totals.bridgeMetrics.uniqueRequests, 1);
});

await test('a Mayan-shaped deposit whose recipient is not a registry address is admitted', () => {
  const raw = tx({
    sig: 'mayan1', programs: [MAYAN, 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'],
    deltas: { sol: solUnits(-1111.002133796), solDecimals: 9, tokens: [] },
    transfers: [
      { a: SUBJECT, b: 'Fee111', token: SOL, units: solUnits(1.111), decimals: 9 },
      { a: SUBJECT, b: ORDER, token: SOL, units: solUnits(1109.889), decimals: 9 },
    ],
  });
  const hops = bridgeHops({ root: SUBJECT, rows: [raw] }, { hidden: new Set() });
  assert.equal(hops[0].bridgeId, 'mayan');
  assert.equal(hops[0].program, ORDER);
  const totals = analyticsOf(hops, [leg({ signature: 'mayan1', amount: 1109.889, units: solUnits(1109.889), value_usd: 63138.75, to_address: ORDER })]).totals;
  assert.equal(totals.exitedBridgesUsd, 63138.75);
});

await test('an unrelated transfer inside a bridge transaction is not a bridge leg', () => {
  const raw = tx({
    transfers: [
      { a: SUBJECT, b: ORDER, token: SOL, units: solUnits(10), decimals: 9 },
      { a: SUBJECT, b: OTHER, token: SOL, units: solUnits(5), decimals: 9 },
    ],
  });
  const hops = bridgeHops({ root: SUBJECT, rows: [raw] }, { hidden: new Set() });
  const totals = analyticsOf(hops, [
    leg(),
    leg({ hop_index: 1, amount: 5, units: solUnits(5), value_usd: 500, to_address: OTHER }),
  ]).totals;
  assert.equal(totals.bridgeInitiatedUsd, 1000);
  assert.equal(totals.exitedBridgesUsd, 1000);
});

await test('a fully refunded request contributes zero and keeps both transactions', () => {
  const hops = bridgeHops({ root: SUBJECT, rows: [tx()] }, { hidden: new Set() });
  const rows = [
    leg(),
    // Request linkage is what makes this a confirmed refund: the row names the
    // deposit transaction it returns. The deposit account alone never does, and a
    // generic refund flag states only the kind of payment.
    leg({ signature: 'refund1', hop_index: 0, amount: 10, units: solUnits(10), value_usd: 1000, from_address: ORDER, to_address: SUBJECT, block_time: 1_100, refundOfSignature: 'sig1', refund: true }),
  ];
  const totals = analyticsOf(hops, rows).totals;
  assert.equal(totals.bridgeInitiatedUsd, 1000);
  assert.equal(totals.bridgeRefundedUsd, 1000);
  assert.equal(totals.bridgeNetOutstandingUsd, 0);
  assert.equal(totals.exitedBridgesUsd, 0);
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.requests[0].state, 'refunded');
});

await test('a partial refund reduces the outstanding value', () => {
  const hops = bridgeHops({ root: SUBJECT, rows: [tx()] }, { hidden: new Set() });
  const rows = [
    leg(),
    leg({ signature: 'refund1', hop_index: 0, amount: 4, units: solUnits(4), value_usd: 400, from_address: ORDER, to_address: SUBJECT, block_time: 1_100, refundOfSignature: 'sig1', refund: true }),
  ];
  const totals = analyticsOf(hops, rows).totals;
  assert.equal(totals.bridgeRefundedUsd, 400);
  assert.equal(totals.bridgeNetOutstandingUsd, 600);
  assert.equal(reconcileBridges({ hops, rows, wallet: SUBJECT }).requests[0].state, 'partially-refunded');
});

await test('a cross-asset arrival is never treated as a refund', () => {
  const hops = bridgeHops({ root: SUBJECT, rows: [tx()] }, { hidden: new Set() });
  const rows = [
    leg(),
    leg({
      signature: 'refund1', hop_index: 0, mint: USDC, symbol: 'USDC', amount: 85528,
      units: tokenUnits(85528, 6), value_usd: 85528, from_address: ORDER, to_address: SUBJECT, block_time: 1_100,
    }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.requests[0].refundedUsd, 0);
  assert.equal(recon.requests[0].netOutstandingUsd, 1000);
});

await test('a pending destination is not a verified settlement', () => {
  const hops = bridgeHops({ root: SUBJECT, rows: [tx()] }, { hidden: new Set() });
  const pending = [{ ...hops[0], bridgeOrderId: 'order-1', enrichment: 'pending' }];
  const totals = analyticsOf(pending, [leg()]).totals;
  assert.equal(totals.bridgeSettledUsd, 0);
  assert.equal(totals.bridgeMetrics.pendingRequests, 1);
  // A provider record that reports a destination but no success is a probable
  // destination, never a verified settlement.
  const probable = [{ ...hops[0], bridgeOrderId: 'order-1', enrichment: 'resolved', destTxHash: '0xabc' }];
  assert.equal(analyticsOf(probable, [leg()]).totals.bridgeSettledUsd, 0);
  const settled = [{ ...hops[0], bridgeOrderId: 'order-1', status: 'success', destTxHash: '0xabc', destChain: 'Ethereum', destAddress: '0xrecipient' }];
  assert.equal(analyticsOf(settled, [leg()]).totals.bridgeSettledUsd, 1000);
});

await test('duplicate legs are one transfer', () => {
  const hops = bridgeHops({ root: SUBJECT, rows: [tx()] }, { hidden: new Set() });
  const totals = analyticsOf(hops, [leg(), leg()]).totals;
  assert.equal(totals.pricedCount, 1);
  assert.equal(totals.bridgeInitiatedUsd, 1000);
});

await test('several legs of one request are one request and one settlement', () => {
  const raw = tx({
    transfers: [
      { a: SUBJECT, b: ORDER, token: SOL, units: solUnits(6), decimals: 9 },
      { a: SUBJECT, b: OTHER, token: SOL, units: solUnits(4), decimals: 9 },
    ],
  });
  const hops = bridgeHops({ root: SUBJECT, rows: [raw] }, { hidden: new Set() });
  const rows = [
    leg({ amount: 6, units: solUnits(6), value_usd: 600 }),
    leg({ hop_index: 1, amount: 4, units: solUnits(4), value_usd: 400, to_address: OTHER }),
  ];
  const recon = reconcileBridges({ hops: [{ ...hops[0], legIndices: [0, 1] }], rows, wallet: SUBJECT });
  assert.equal(recon.metrics.uniqueRequests, 1);
  assert.equal(recon.metrics.transferLegs, 2);
  assert.equal(recon.requests[0].initiatedUsd, 1000);
});

await test('a heuristic round trip stays suspected without protocol evidence', () => {
  const rows = [
    leg({ signature: 'rt', hop_index: 0, value_usd: 500 }),
    leg({ signature: 'rt', hop_index: 1, amount: 10, units: solUnits(10), value_usd: 500, from_address: OTHER, to_address: SUBJECT, block_time: 1_000 }),
  ];
  const totals = buildValueAnalytics({ rows, wallet: SUBJECT, labelFor: () => null, bridgeNameFor: () => null }).totals;
  assert.equal(totals.churnClasses.verified, 0);
  assert.ok(totals.churnClasses.suspected + totals.churnClasses.other > 0);
});

await test('protocol evidence raises a match to a verified flash loan', () => {
  const rows = [
    leg({ signature: 'flash', hop_index: 0, value_usd: 500 }),
    leg({ signature: 'flash', hop_index: 1, amount: 10, units: solUnits(10), value_usd: 500, from_address: OTHER, to_address: SUBJECT, block_time: 1_000 }),
  ];
  const evidence = new Map([['flash', { programs: ['KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD'], type: 'FLASH_REPAY_RESERVE_LIQUIDITY' }]]);
  const totals = buildValueAnalytics({ rows, wallet: SUBJECT, labelFor: () => null, bridgeNameFor: () => null, evidence }).totals;
  assert.equal(totals.churnClasses.verified, 2);
  assert.equal(totals.verifiedFlashLoanUsd, 1000);
});

await test('direction is never decided by comparing two different assets', () => {
  const raw = tx({
    // A Mayan account that is not one of the deposit programs: the bridge is
    // recognised, the instruction role says nothing, and the two sides moved
    // different assets, so the direction stays unresolved.
    programs: ['GFRP4yXUjvcQemf2zRJN8w9sPNaDk5PyBUQdPHD1AzLp'],
    deltas: {
      sol: solUnits(-1500), solDecimals: 9,
      tokens: [{ t: USDC, u: tokenUnits(85528, 6), d: 6 }],
    },
    transfers: [
      { a: SUBJECT, b: ORDER, token: SOL, units: solUnits(1500), decimals: 9 },
      { a: OTHER, b: SUBJECT, token: USDC, units: tokenUnits(85528, 6), decimals: 6 },
    ],
  });
  const hops = bridgeHops({ root: SUBJECT, rows: [raw] }, { hidden: new Set() });
  assert.equal(hops.length, 1);
  assert.equal(hops[0].direction, 'unresolved');
  assert.equal(outboundHops(hops).length, 0);
  assert.equal(inboundHops(hops).length, 0);
  assert.equal(unresolvedHops(hops).length, 1);
});

await test('a page budget is enforced before retrieval', () => {
  const job = newTraceJob(SUBJECT, 2, undefined, 200);
  job.pages = 199;
  assert.equal(canRetrieve(job), true);
  job.pages = 200;
  assert.equal(canRetrieve(job), false);
  job.pages = 205;
  assert.equal(canRetrieve(job), false);
});

await test('repeated resume at the boundary never adds another page', () => {
  const job = newTraceJob(SUBJECT, 2, undefined, 200);
  job.pages = 199;
  let retrieved = 0;
  for (let run = 0; run < 5 && canRetrieve(job); run += 1) {
    while (canRetrieve(job)) { job.pages += 1; retrieved += 1; }
  }
  assert.equal(job.pages, 200);
  assert.equal(retrieved, 1);
});

await test('an unlimited investigation is never blocked by the guard', () => {
  const job = newTraceJob(SUBJECT, 2, undefined, 0);
  job.pages = 5000;
  assert.equal(canRetrieve(job), true);
});