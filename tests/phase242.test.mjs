// Executable checks for Phase 2.4.2: historical counterparty pricing wired into
// the Overview, the eight pricing states, four counterparty directions, the
// concentration reconciliation, TRACE's financial disclosure and the corrected
// layout diagnostics.
// Run with: node tests/phase242.test.mjs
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

const entry = `export * from '@/lib/overview-model';
export * from '@/lib/counterparty-scope';
export * from '@/lib/financial-metrics';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const { counterpartyRanking, overviewValue, overviewSignals, PRICING_STATE, pricingState, summarizeCounterparties, FINANCIAL_METRICS } = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const noLabels = () => null;

// A timeline entry, the shape buildTimeline produces.
const entryOf = (counterparty, inbound, usd, time = 100) => ({
  counterparty, inbound, usd, token: 'USDC', units: '1000000', decimals: 6, time,
  signature: `sig-${counterparty}-${time}-${inbound ? 'in' : 'out'}`,
});

// A priced engine row, the shape summarizeCounterparties reads.
const pricedRow = (direction, address, value, confidence = 'exact', key = `${direction}-${address}`) => ({
  key,
  from_address: direction === 'out' ? 'W' : address,
  to_address: direction === 'out' ? address : 'W',
  confidence,
  value_usd: value,
  block_time: 100,
  mint: 'USDC',
  decimals: 6,
  amount: String(Math.round(value * 1e6)),
});

const historical = rows => summarizeCounterparties(rows, 'W', { churn: new Set(), keyOf: row => row.key });

// --- 1. pricing states ------------------------------------------------------
await test('1. an empty or missing historical array is never valid historical pricing', () => {
  const empty = counterpartyRanking({ entries: [entryOf('A', true, 100)], labelFor: noLabels, priced: [] });
  assert.notEqual(empty.scope.basis, 'historical', 'an empty array is not a pricing run');
  assert.equal(empty.scope.state, 'estimate', 'and it is labelled as an estimate');
  const none = counterpartyRanking({ entries: [], priced: null });
  assert.equal(none.scope.state, 'unavailable');
  assert.equal(none.scope.denominator, 0);
  const pending = counterpartyRanking({ entries: [], priced: null, pending: true });
  assert.equal(pending.scope.state, 'pending');
  assert.equal(PRICING_STATE.pending, 'Historical pricing pending');
  assert.equal(PRICING_STATE.stale, 'Stale historical pricing');
  assert.equal(PRICING_STATE.zero, 'Zero-valued priced activity');
});

await test('2. every pricing state has a distinct label and is reachable', () => {
  const labels = Object.values(PRICING_STATE);
  assert.equal(new Set(labels).size, labels.length, 'no two states share a label');
  assert.equal(pricingState({ basis: 'historical', priced: 2, unpriced: 0, denominator: 10 }), 'historical');
  assert.equal(pricingState({ basis: 'historical', priced: 2, unpriced: 1, denominator: 10 }), 'partial');
  assert.equal(pricingState({ basis: 'historical', priced: 2, unpriced: 0, denominator: 10, stale: true }), 'stale');
  assert.equal(pricingState({ basis: 'historical', priced: 2, unpriced: 0, denominator: 0 }), 'zero');
  assert.equal(pricingState({ basis: 'historical', priced: 0, unpriced: 2, denominator: 0 }), 'unpriced');
  assert.equal(pricingState({ basis: 'none', priced: 0, unpriced: 0 }), 'unavailable');
  assert.equal(pricingState({ basis: 'estimate', priced: 1, unpriced: 0, denominator: 5 }), 'estimate');
});

await test('3. fully unpriced counterparties never become $0 and carry no share', () => {
  const rows = historical([pricedRow('out', 'A', 0, 'unpriced', 'k1'), pricedRow('in', 'B', 0, 'unpriced', 'k2')]);
  const ranked = counterpartyRanking({ entries: [entryOf('A', false, null), entryOf('B', true, null)], priced: [...rows.byAddress.values()], scope: rows.scope });
  assert.equal(ranked.scope.state, 'unpriced');
  assert.equal(ranked.scope.denominator, 0);
  assert.ok(ranked.rows.every(row => row.share === null), 'no share is claimed');
  assert.ok(ranked.rows.every(row => row.valued === false), 'and no dollar figure exists');
  assert.equal(ranked.rows[0].unpriced + ranked.rows[1].unpriced, 2);
});

await test('4. a partially priced bidirectional counterparty states both sides', () => {
  const rows = historical([pricedRow('out', 'A', 500, 'exact', 'k1'), pricedRow('in', 'A', 0, 'unpriced', 'k2')]);
  const ranked = counterpartyRanking({ entries: [entryOf('A', false, 500), entryOf('A', true, null)], priced: [...rows.byAddress.values()], scope: rows.scope });
  const row = ranked.rows[0];
  assert.equal(row.direction, 'both');
  assert.equal(row.inCount, 1);
  assert.equal(row.outCount, 1);
  assert.equal(row.priced, 1);
  assert.equal(row.unpriced, 1);
  assert.equal(row.valued, true);
  assert.equal(row.share, 100);
  assert.equal(ranked.scope.state, 'partial');
});

await test('5. historical data arriving later re-ranks without losing a wallet', () => {
  const entries = [entryOf('A', false, 300), entryOf('B', true, 200)];
  const before = counterpartyRanking({ entries, priced: null });
  assert.equal(before.scope.basis, 'estimate');
  const rows = historical([pricedRow('out', 'A', 300), pricedRow('in', 'B', 200)]);
  const after = counterpartyRanking({ entries, priced: [...rows.byAddress.values()], scope: rows.scope });
  assert.equal(after.scope.basis, 'historical');
  assert.deepEqual(after.all.map(row => row.address).sort(), before.all.map(row => row.address).sort());
  assert.equal(after.scope.denominator, 500);
  assert.equal(entries.length, 2, 'the input entries are not mutated');
  assert.equal(JSON.stringify(counterpartyRanking({ entries, priced: [...rows.byAddress.values()], scope: rows.scope })), JSON.stringify(after), 'the ranking is deterministic');
});

// --- 2. concentration -------------------------------------------------------
const nine = [900, 800, 700, 600, 500, 400, 300, 200, 100];
const nineEntries = nine.map((value, index) => entryOf(`P${index + 1}`, false, value, 100 + index));
const nineRanked = counterpartyRanking({ entries: nineEntries, priced: null });

await test('6. the top six are kept and everyone else is one Other band', () => {
  assert.equal(nineRanked.rows.length, 6);
  assert.equal(nineRanked.other.peers, 3);
  assert.equal(nineRanked.other.usd, 600);
  assert.equal(nineRanked.other.count, 3);
  assert.equal(nineRanked.scope.peers, 9);
  assert.equal(nineRanked.scope.pricedPeers, 9);
  assert.equal(nineRanked.scope.unpricedPeers, 0);
});

await test('7. the displayed rows and Other reconcile with the total in dollars', () => {
  const sum = nineRanked.scope.displayedUsd + nineRanked.other.usd;
  assert.ok(Math.abs(sum - nineRanked.scope.denominator) <= 0.02, `rows ${sum} against total ${nineRanked.scope.denominator}`);
  assert.equal(nineRanked.other.share, Math.round((nineRanked.other.usd / nineRanked.scope.denominator) * 100));
  assert.equal(nineRanked.scope.displayedShare + nineRanked.other.share, 100);
});

await test('8. a counterparty outside the top six is still selectable', () => {
  assert.equal(nineRanked.all.length, 9);
  assert.ok(nineRanked.rows.every(row => row.address !== 'P9'), 'P9 is not in the compact list');
  const picked = nineRanked.all.find(row => row.address === 'P9');
  assert.ok(picked, 'but it resolves for TRACE');
  assert.equal(picked.usd, 100);
  assert.equal(picked.share, 2);
});

await test('9. a pricing update re-ranks without resetting the selected wallet', () => {
  const entries = [entryOf('A', false, 300), entryOf('B', false, 700)];
  const first = counterpartyRanking({ entries, priced: null });
  assert.equal(first.all.find(row => row.address === 'B').usd, 700);
  const rows = historical([pricedRow('out', 'A', 300), pricedRow('out', 'B', 1000)]);
  const second = counterpartyRanking({ entries, priced: [...rows.byAddress.values()], scope: rows.scope });
  const picked = second.all.find(row => row.address === 'B');
  assert.ok(picked, 'the selected address still resolves after pricing lands');
  assert.equal(picked.usd, 1000);
});

await test('10. rounding never comes from subtracting percentages', () => {
  const entries = [entryOf('A', false, 33.335), entryOf('B', false, 33.335), entryOf('C', false, 33.33)];
  const ranked = counterpartyRanking({ entries, priced: null, limit: 2 });
  assert.equal(ranked.rows.length, 2);
  assert.equal(ranked.other.peers, 1);
  assert.ok(Math.abs(ranked.other.usd - 33.33) <= 0.02, 'Other is the sum of its own values');
  assert.ok(Math.abs(ranked.scope.displayedUsd + ranked.other.usd - ranked.scope.denominator) <= 0.02);
  const percentSum = ranked.rows[0].share + ranked.rows[1].share + ranked.other.share;
  assert.ok(percentSum >= 97 && percentSum <= 103, `rounded percentages may not total 100, got ${percentSum}`);
});

// --- 3. one basis across surfaces ------------------------------------------
const mixedRows = [
  pricedRow('out', 'A', 400, 'exact', 'k1'),
  pricedRow('in', 'A', 100, 'exact', 'k2'),
  pricedRow('out', 'B', 250, 'exact', 'k3'),
  pricedRow('in', 'B', 0, 'unpriced', 'k4'),
  pricedRow('out', 'C', 0, 'unpriced', 'k5'),
];
const mixedHistorical = historical(mixedRows);
const mixedEntries = [
  entryOf('A', false, 400), entryOf('A', true, 100),
  entryOf('B', false, 250), entryOf('B', true, null),
  entryOf('C', false, null),
];
const mixedRanked = counterpartyRanking({ entries: mixedEntries, priced: [...mixedHistorical.byAddress.values()], scope: mixedHistorical.scope });

await test('11. the Overview, the priced engine and the KPI strip share one denominator', () => {
  assert.equal(mixedHistorical.scope.denominator, 750);
  assert.ok(Math.abs(mixedRanked.scope.denominator - mixedHistorical.scope.denominator) <= 0.02);
  const rowSum = mixedRanked.all.reduce((sum, row) => sum + row.usd, 0);
  assert.ok(Math.abs(rowSum - mixedHistorical.scope.denominator) <= 0.02, `rows ${rowSum}`);
  const value = overviewValue({
    totals: { receivedUsd: 100, netOutUsd: 650, netDrainedUsd: 550, grossUsd: 1400, pricedCount: 3, unpricedCount: 2, exitedUsd: 550 },
  });
  assert.ok(Math.abs((value.received + value.sent) - mixedRanked.scope.denominator) <= 0.02);
  assert.equal(mixedRanked.scope.state, 'partial');
  assert.equal(mixedRanked.scope.coverage, 60);
});

await test('12. a historical figure is never replaced by a current estimate', () => {
  const entries = [entryOf('A', false, 9999)];
  const rows = historical([pricedRow('out', 'A', 10)]);
  const ranked = counterpartyRanking({ entries, priced: [...rows.byAddress.values()], scope: rows.scope });
  assert.equal(ranked.rows[0].usd, 10, 'the stored price point wins over the estimate');
  assert.equal(ranked.rows[0].basis, 'historical');
  assert.equal(ranked.scope.state, 'historical');
});

await test('13. the signals state the pricing basis and never claim a figure it lacks', () => {
  const partial = overviewSignals({ value: { unpricedCount: 2, exchanges: null }, counterparties: mixedRanked.rows, scope: mixedRanked.scope, gaps: [], poisoning: 0, deposits: [], bridged: [], repeated: 0, concentration: null, largest: null, dayCount: 1 });
  assert.ok(partial.unknown.some(line => /no price point/.test(line)));
  const estimate = counterpartyRanking({ entries: nineEntries, priced: null });
  const estimated = overviewSignals({ value: { unpricedCount: 0 }, counterparties: estimate.rows, scope: estimate.scope, gaps: [], poisoning: 0, deposits: [], bridged: [], repeated: 0, concentration: null, largest: null, dayCount: 1 });
  assert.ok(estimated.unknown.some(line => /current price estimates/.test(line)));
  const unpricedRows = historical([pricedRow('out', 'A', 0, 'unpriced')]);
  const unpriced = counterpartyRanking({ entries: [entryOf('A', false, null)], priced: [...unpricedRows.byAddress.values()], scope: unpricedRows.scope });
  const none = overviewSignals({ value: { unpricedCount: 1 }, counterparties: unpriced.rows, scope: unpriced.scope, gaps: [], poisoning: 0, deposits: [], bridged: [], repeated: 0, concentration: null, largest: null, dayCount: 1 });
  assert.ok(none.unknown.some(line => /No transfer could be valued/.test(line)));
});

// --- 4. dictionary and wiring ----------------------------------------------
await test('14. every displayed figure has a dictionary entry with all nine fields', () => {
  const ids = FINANCIAL_METRICS.map(metric => metric.id);
  for (const id of ['grossUsd', 'movedOutUsd', 'movedInUsd', 'netMovedUsd', 'netOutUsd', 'receivedUsd', 'netDrainedUsd', 'exitedUsd', 'churnUsd', 'pricedCount', 'unpricedCount']) {
    assert.ok(ids.includes(id), `${id} is defined`);
  }
  for (const metric of FINANCIAL_METRICS) {
    for (const field of ['definition', 'formula', 'includes', 'excludes', 'sign', 'churn', 'basis']) {
      assert.ok(metric[field] && String(metric[field]).length > 0, `${metric.id} states ${field}`);
    }
  }
});

await test('15. TraceReport ranks from the historical payload and passes its scope', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /counterpartyRanking\(\{/);
  assert.match(report, /priced: priced\?\.summary \? \(priced\.counterparties \?\? \[\]\) : null/);
  assert.match(report, /stale: !!priced\?\.stale/);
  assert.match(report, /scope: ranking\.scope/);
  assert.match(report, /overview\.ranking\.all\.find/);
  assert.doesNotMatch(report, /overviewCounterparties\(entries/, 'the old estimate-only call is gone');
  assert.doesNotMatch(report, /await fetch\(|coin_history|coingecko/i, 'no price request is added');
});

await test('16. the compact list and TRACE carry all four directions', () => {
  const bars = read('src/components/trace/overview/CounterpartyBars.jsx');
  assert.match(bars, /DIRECTION_LABELS/);
  assert.match(bars, /row\.inCount\)\} in · \{count\(row\.outCount\)\} out/);
  assert.match(bars, /value moved each way/);
  assert.match(bars, /Other \{count\(other\.peers\)\} counterpart/);
  assert.match(bars, /ov-peer-foot/);
  assert.match(bars, /View all counterparties/);
  assert.match(bars, /not valued/, 'an unpriced peer is not printed as $0');
  const panel = read('src/components/trace/workspace/TraceIntelligencePanel.jsx');
  assert.match(panel, /DIRECTION_LABELS|directionSentence/);
  assert.match(panel, /both directions/);
  assert.match(panel, /How these figures differ/);
  assert.match(panel, /metric\.definition/);
});

await test('17. diagnostics measure the active layer only, on all four edges', () => {
  const diag = read('src/components/trace/workspace/LayoutDiagnostics.jsx');
  assert.match(diag, /data-active="true"/);
  assert.match(diag, /excluded: !active/);
  assert.match(diag, /const EDGES = \['top', 'left', 'right', 'bottom'\]/, 'all four edges are checked');
  assert.match(diag, /for \(const edge of EDGES\) if \(past\[edge\]\) edges\.push\(`viewport:\$\{edge\}`\)/);
  assert.match(diag, /for \(const edge of EDGES\) if \(inside\[edge\]\) edges\.push\(`parent:\$\{nameOf\(parent\)\}:\$\{edge\}`\)/);
  assert.match(diag, /measuredScope/);
  assert.doesNotMatch(diag, /document\.querySelector\('\.ws-center'\)/, 'no unscoped measurement');
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);