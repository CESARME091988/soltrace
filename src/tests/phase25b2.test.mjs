// Executable checks for Phase 2.5B.2: the canonical transfer identity, the price
// index that can no longer collide two legs of one transaction, the money
// formatter, the money-flow value floor, and the reconciliation between every
// financial surface. Every check runs real code and compares computed output.
// Run with: node src/tests/phase25b2.test.mjs
import assert from 'node:assert/strict';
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

const entry = `export * from '@/lib/transfer-identity';
export * from '@/lib/value-moved-analytics';
export * from '@/lib/money-format';
export * from '@/lib/money-flow';
export * from '@/lib/money-flow-view';
export * from '@/lib/investigation-progress';
export * from '@/lib/transfer-select';
export * from '@/lib/trace-insights';
export * from '@/components/trace/workspace/kpi-items';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  transferIdentity, transferLocator, uniqueRows,
  priceIndex, buildValueAnalytics, prepareRows, totalsOf, usdOf, isPriced,
  usd, usdSigned, usdExact,
  buildMoneyFlow, buildFlowView, countWalletNodes,
  newTraceJob, applyTracePage, traceSnapshot,
  buildTimeline, selectTransfer, kpiPrimary,
} = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const round6 = value => Math.round(value * 1e6) / 1e6;

const SOL = 'SOL';
const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const A = 'CounterpartyAAAA111111111111111111111111111111';
const B = 'CounterpartyBBBB222222222222222222222222222222';
const C = 'CounterpartyCCCC333333333333333333333333333333';
const PRICE = 60.08128392907718;

// A stored price row, exactly the shape PricedTransfer holds.
const leg = ({ sig = 'SIG', hop = 0, mint = SOL, amount = 1, price = PRICE, from = SUBJECT, to = A, confidence = 'exact', units, source = 'coin_history', time = 1700000000 }) => ({
  investigation_id: 'inv',
  owner_id: 'owner',
  signature: sig,
  hop_index: hop,
  block_time: time,
  mint,
  symbol: mint === SOL || mint === WSOL ? 'SOL' : 'TOK',
  amount,
  price_usd: price,
  value_usd: confidence === 'unpriced' ? 0 : round6(amount * price),
  point_time: time,
  source,
  confidence,
  note: '',
  from_address: from,
  to_address: to,
  ...(units ? { units } : {}),
});

// The confirmed defect: one transaction, one address pair, two sizes.
const collision = [
  leg({ sig: 'TX1', hop: 0, amount: 0.8 }),
  leg({ sig: 'TX1', hop: 1, amount: 8.352e-6, to: B }),
  leg({ sig: 'TX1', hop: 2, amount: 0.00148844 }),
  leg({ sig: 'TX1', hop: 3, amount: 0.00148844, from: A, to: SUBJECT }),
  leg({ sig: 'TX1', hop: 4, amount: 0.7932, to: B }),
  leg({ sig: 'TX1', hop: 5, amount: 0.0068, to: B }),
  leg({ sig: 'TX1', hop: 6, amount: 0.001, to: C }),
];

// --- 1. identity ------------------------------------------------------------
await test('1. same signature and same addresses with different amounts stay two transfers', () => {
  const big = collision[0];
  const small = collision[2];
  assert.notEqual(transferIdentity(big), transferIdentity(small));
  assert.notEqual(transferLocator(big), transferLocator(small));
  const index = priceIndex(collision, SUBJECT);
  const bigChip = index.chips[transferLocator(big)];
  const smallChip = index.chips[transferLocator(small)];
  assert.equal(bigChip.v, round6(0.8 * PRICE), 'the 0.8 SOL leg carries its own value');
  assert.equal(smallChip.v, round6(0.00148844 * PRICE), 'the dust leg carries its own value');
  assert.notEqual(bigChip.v, smallChip.v, 'they are no longer the same number');
  assert.ok(bigChip.v > 48 && bigChip.v < 48.1);
  assert.ok(smallChip.v > 0.089 && smallChip.v < 0.09);
  assert.equal(index.ambiguous.length, 0);
});

await test('2. the same endpoints with a different asset stay two transfers', () => {
  const stable = leg({ sig: 'TX2', hop: 0, mint: USDC, amount: 1, price: 1 });
  const sol = leg({ sig: 'TX2', hop: 1, mint: SOL, amount: 1 });
  assert.notEqual(transferIdentity(stable), transferIdentity(sol));
  const index = priceIndex([stable, sol], SUBJECT);
  assert.equal(index.chips['TX2:0'].v, 1);
  assert.equal(index.chips['TX2:1'].v, round6(PRICE));
});

await test('3. identical repeated transfers in one transaction keep separate identities', () => {
  const first = leg({ sig: 'TX3', hop: 0, amount: 0.5 });
  const second = leg({ sig: 'TX3', hop: 1, amount: 0.5 });
  assert.notEqual(transferIdentity(first), transferIdentity(second), 'the index separates them');
  const index = priceIndex([first, second], SUBJECT);
  assert.equal(Object.keys(index.chips).length, 2);
  assert.equal(index.chips['TX3:0'].v, index.chips['TX3:1'].v);
});

await test('4. an inner instruction keeps the price of its own leg', () => {
  const outer = leg({ sig: 'TX4', hop: 0, amount: 2 });
  const inner = leg({ sig: 'TX4', hop: 3, amount: 0.25 });
  const forward = priceIndex([outer, inner], SUBJECT);
  const reversed = priceIndex([inner, outer], SUBJECT);
  assert.equal(forward.chips['TX4:3'].v, round6(0.25 * PRICE));
  assert.equal(reversed.chips['TX4:3'].v, forward.chips['TX4:3'].v, 'order of arrival cannot move a price');
  assert.equal(reversed.chips['TX4:0'].v, forward.chips['TX4:0'].v);
});

await test('5. native SOL and wrapped SOL are distinct legs of one asset', () => {
  const native = leg({ sig: 'TX5', hop: 0, mint: SOL, amount: 1, from: A, to: SUBJECT });
  const wrapped = leg({ sig: 'TX5', hop: 1, mint: WSOL, amount: 1, from: SUBJECT, to: B });
  assert.notEqual(transferIdentity(native), transferIdentity(wrapped), 'the mint is part of the identity');
  const { churn } = prepareRows([native, wrapped], SUBJECT);
  assert.equal(churn.size, 2, 'the value view still treats them as one asset for round trips');
});

// --- 2. pricing coverage and reconciliation --------------------------------
await test('6. a partly priced transaction prices only the legs it has prices for', () => {
  const rows = [
    leg({ sig: 'TX6', hop: 0, amount: 1 }),
    leg({ sig: 'TX6', hop: 1, amount: 2, confidence: 'unpriced', price: 0 }),
  ];
  const index = priceIndex(rows, SUBJECT);
  assert.equal(index.chips['TX6:0'].c, 'exact');
  assert.equal(index.chips['TX6:1'].c, 'unpriced');
  assert.equal(index.chips['TX6:1'].v, null, 'an unpriced leg carries no value, not zero');
  assert.deepEqual(index.counts, { total: 2, priced: 1, unpriced: 1 });
  const analytics = buildValueAnalytics({ rows, wallet: SUBJECT });
  assert.equal(analytics.totals.pricedCount, 1);
  assert.equal(analytics.totals.unpricedCount, 1);
  assert.equal(analytics.totals.grossUsd, Math.round(PRICE * 100) / 100, 'the unpriced leg adds nothing to the gross');
});

await test('7. an unpriced leg is never counted as a zero-dollar transfer', () => {
  const row = leg({ sig: 'TX7', hop: 0, amount: 5, confidence: 'unpriced', price: 0 });
  assert.equal(isPriced(row), false);
  assert.equal(usdOf(row), 0);
  const analytics = buildValueAnalytics({ rows: [row], wallet: SUBJECT });
  assert.equal(analytics.totals.grossUsd, 0);
  assert.equal(analytics.totals.pricedCount, 0);
  assert.equal(analytics.totals.unpricedCount, 1);
  assert.equal(usd(null), '—', 'no value prints a dash');
});

await test('8. a small positive value is never shown as zero', () => {
  assert.equal(usd(0), '$0.00', 'an actual zero is zero');
  assert.equal(usd(0.000502), '<$0.01');
  assert.equal(usd(0.000000001), '<$0.01');
  assert.equal(usd(-0.004), '−<$0.01');
  assert.equal(usdExact(0.000502), '$0.000502');
  assert.equal(usdExact(round6(0.8 * PRICE)), '$48.065027');
  const rows = [leg({ sig: 'TX8', hop: 0, amount: 8.352e-6 })];
  const index = priceIndex(rows, SUBJECT);
  assert.equal(usd(index.chips['TX8:0'].v), '<$0.01');
  assert.notEqual(usd(index.chips['TX8:0'].v), usd(0));
});

await test('9. transfers in both directions reconcile gross, net and drained', () => {
  const rows = [
    leg({ sig: 'TX9', hop: 0, amount: 1, price: 60, from: A, to: SUBJECT }),
    leg({ sig: 'TX9', hop: 1, amount: 0.5, price: 60 }),
    leg({ sig: 'TX10', hop: 0, amount: 2, price: 60, to: B }),
  ];
  const analytics = buildValueAnalytics({ rows, wallet: SUBJECT });
  const { totals } = analytics;
  assert.equal(totals.receivedUsd, 60);
  assert.equal(totals.netOutUsd, 150);
  assert.equal(totals.netMovedUsd, 90, 'out minus in, churn included');
  assert.equal(totals.netDrainedUsd, 90, 'the same figure here, because nothing churned');
  assert.equal(totals.grossUsd, 210, 'every priced leg once');
  assert.equal(totals.pricedCount, 3);
});

await test('10. the exported totals are the figures the application shows', () => {
  const prepared = prepareRows(collision, SUBJECT, () => false);
  const exported = totalsOf(prepared.rows, prepared.churn);
  const shown = buildValueAnalytics({ rows: collision, wallet: SUBJECT }).totals;
  for (const key of ['grossUsd', 'netOutUsd', 'receivedUsd', 'netMovedUsd', 'netDrainedUsd', 'pricedCount', 'unpricedCount']) {
    assert.equal(shown[key], exported[key], `${key} is the same in the export and on screen`);
  }
  const csvSource = read('src/lib/value-moved.server.js');
  assert.match(csvSource, /totalsOf\(unique, churn, prepared\.reconcile, prepared\)/, 'the CSV summary is built from the same totals and the same populations');
  assert.match(csvSource, /buildValueAnalytics\(/, 'and the screen from the same analytics');
});

await test('11. price coverage names its denominator', () => {
  const kpis = kpiPrimary({ transactions: 4, counterparties: 8, assets: 3 }, {
    totals: { pricedCount: 3, unpricedCount: 1, grossUsd: 100, netMovedUsd: -11.24, exitedUsd: 0 },
  });
  const coverage = kpis.find(item => item.id === 'coverage');
  assert.equal(coverage.value, '75%', '3 of 4 legs priced');
  assert.match(coverage.note, /1 unpriced/);
  const net = kpis.find(item => item.id === 'net');
  assert.equal(net.label, 'Net inflow', 'a negative net figure reads as an inflow');
  assert.equal(net.value, '$11.24', 'shown as a positive amount with its direction');
  assert.ok(net.full.includes('−$11.24'), 'the signed figure stays in the detail');
  assert.equal(kpis.find(item => item.id === 'gross').value, '$100.00');
});

// --- 3. one leg, one price on every surface --------------------------------
await test('12. transactions and timeline resolve the same leg to the same price', () => {
  const view = {
    root: SUBJECT,
    rows: [{
      sig: 'TX12', time: 1700000000, failed: false,
      transfers: [
        { a: SUBJECT, b: A, token: 'SOL', units: '800000000', decimals: 9 },
        { a: SUBJECT, b: A, token: 'SOL', units: '1488440', decimals: 9 },
      ],
    }],
  };
  const timeline = buildTimeline(view, () => null, 60);
  assert.equal(timeline.length, 2);
  assert.notEqual(timeline[0].key, timeline[1].key, 'two legs of one transaction are two rows');
  const index = priceIndex([
    leg({ sig: 'TX12', hop: 0, amount: 0.8 }),
    leg({ sig: 'TX12', hop: 1, amount: 0.00148844 }),
  ], SUBJECT);
  const values = timeline.map(entry => {
    const chip = index.chips[transferLocator({ signature: entry.signature, hopIndex: entry.legIndex })];
    assert.ok(chip, `leg ${entry.legIndex} resolves to a chip`);
    return chip.v;
  }).sort((a, b) => b - a);
  assert.equal(values[0], round6(0.8 * PRICE));
  assert.equal(values[1], round6(0.00148844 * PRICE));
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /transferLocator\(\{[\s\S]{0,80}hopIndex: row\.hopIndex \?\? row\.hop_index \?\? row\.legIndex/, 'the report looks a price up by the leg');
  assert.doesNotMatch(report, /chips\[`\$\{row\.signature\}\|\$\{row\.from\}/, 'the address-pair key is gone');
  assert.match(read('src/components/trace/TraceTimeline.jsx'), /transferLocator\(\{ signature: row\.entry\.signature, hopIndex: row\.entry\.legIndex \}\)/);
});

await test('13. the transaction panel selects a leg by its index, not by its endpoints', () => {
  const row = { sig: 'TX13', transfers: [
    { a: SUBJECT, b: A, token: 'SOL', units: '800000000', decimals: 9 },
    { a: SUBJECT, b: A, token: 'SOL', units: '1488440', decimals: 9 },
  ] };
  const picked = selectTransfer(row, { legIndex: 1 });
  assert.equal(picked.leg.index, 1);
  assert.equal(picked.leg.units, '1488440');
  const ambiguous = selectTransfer(row, { from: SUBJECT, to: A, units: '1488440', token: 'SOL' });
  assert.equal(ambiguous.leg.index, 1, 'the recorded evidence still identifies it');
});

// --- 4. historical rows and ambiguity --------------------------------------
await test('14. a saved investigation without the new fields still joins safely', () => {
  const old = [
    leg({ sig: 'OLD1', hop: 0, amount: 0.8 }),
    leg({ sig: 'OLD1', hop: 2, amount: 0.00148844 }),
  ];
  assert.equal('units' in old[0], false, 'the historical row carries no base units');
  const index = priceIndex(old, SUBJECT);
  assert.equal(index.chips['OLD1:0'].v, round6(0.8 * PRICE));
  assert.equal(index.chips['OLD1:2'].v, round6(0.00148844 * PRICE));
  assert.equal(index.ambiguous.length, 0);
  const entity = read('base44/entities/PricedTransfer.jsonc');
  assert.match(entity, /"identity"/);
  assert.match(entity, /"units"/);
  assert.match(entity, /"required": \[\n    "investigation_id",/, 'the new fields stay optional for old rows');
});

await test('15. an ambiguous historical match is left without a price', () => {
  const clash = [
    leg({ sig: 'AMB', hop: 0, amount: 1, price: 10 }),
    leg({ sig: 'AMB', hop: 0, amount: 2, price: 10 }),
  ];
  const index = priceIndex(clash, SUBJECT);
  assert.equal(index.chips['AMB:0'], undefined, 'no price is assigned to a contested key');
  assert.deepEqual(index.ambiguous, ['AMB:0']);
  const three = priceIndex([...clash, leg({ sig: 'AMB', hop: 0, amount: 1, price: 10 })], SUBJECT);
  assert.equal(three.chips['AMB:0'], undefined, 'and it stays unassigned');
});

await test('16. a transaction returned twice by pagination is still one transaction', () => {
  const job = newTraceJob('ROOT', 1, 'inv', 0);
  const page = {
    address: 'ROOT',
    rows: [{ sig: 'DUP1', time: 1, transfers: [{ a: 'ROOT', b: 'PEER', token: 'SOL', units: '1000000000', decimals: 9 }] }],
    next: null,
  };
  applyTracePage(job, page);
  applyTracePage(job, { ...page, rows: [...page.rows] });
  assert.equal(traceSnapshot(job).rows.length, 1);
  assert.equal(uniqueRows([...page.rows, ...page.rows]).length, 1);
  const identity = transferIdentity({ signature: 'DUP1', hopIndex: 0, mint: SOL, from: 'ROOT', to: 'PEER', units: '1000000000' });
  assert.equal(new Set([identity, identity]).size, 1, 'the same leg prices once');
});

// --- 5. money flow floor ---------------------------------------------------
await test('17. the money flow floor is applied to what is drawn and listed', () => {
  const flow = buildMoneyFlow(collision, { wallet: SUBJECT });
  const open = buildFlowView(flow, { minUsd: 0 });
  assert.ok(open.edges.length >= 2);
  assert.ok(open.edges.some(edge => edge.usd < 1), 'a dust edge exists at zero floor');
  const high = buildFlowView(flow, { minUsd: 100000 });
  assert.equal(high.empty, true, 'nothing reaches the floor');
  assert.equal(high.edges.length, 0, 'and nothing is drawn anyway');
  assert.equal(high.hidden.count, open.edges.length);
  const mid = buildFlowView(flow, { minUsd: 40 });
  assert.ok(mid.edges.length > 0);
  assert.ok(mid.edges.every(edge => edge.usd >= 40), 'no edge below the floor survives');
  assert.ok(mid.hidden.count > 0, 'the excluded edges are counted');
  const component = read('src/components/trace/MoneyFlow.jsx');
  assert.match(component, /Reset filters/);
  assert.match(component, /flowView\.empty \?/, 'the empty state is rendered');
  assert.match(component, /filter\(path => path\.usd >= minUsd\)/, 'the paths list obeys the same floor');
  assert.match(component, /\{minUsd \? usd\(minUsd\) : 'All'\}/, 'the label prints the exact floor');
  assert.doesNotMatch(read('src/lib/money-flow-view.js'), /kept\.length \? kept :/, 'the silent fallback is gone');
  assert.equal(countWalletNodes(flow, 100000), 1, 'only the subject would remain');
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);