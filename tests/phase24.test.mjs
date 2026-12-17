// Executable checks for Phase 2.4.1: one chrome height, a capture environment
// that fits its frame, diagnostics that measure the active presentation, and the
// Overview dashboard built only from figures the report already holds.
// Run with: node tests/phase24.test.mjs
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

const entry = `export * from '@/lib/overview-model';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const labelFor = address => (address === 'EXCHANGE' ? { entity: 'Known exchange', category: 'cex_hot' } : null);

// --- 1. One chrome height ---------------------------------------------------
await test('1. the frame and the stage fallback read one chrome height', () => {
  const ws = read('src/components/app/workstation.css');
  assert.match(ws, /:root\s*\{\s*--ws-chrome:\s*50px/, 'one desktop chrome height');
  assert.match(ws, /@media \(max-width: 900px\)[\s\S]*--ws-chrome:\s*48px/, 'and one mobile height');
  assert.match(ws, /\.st-app \.st-doc--ws\s*\{[^}]*height:\s*calc\(100dvh - var\(--ws-chrome\)\)/);
  const stage = read('src/components/trace/stage.css');
  assert.match(stage, /height:\s*var\(--ws-h, calc\(100dvh - var\(--ws-chrome, 50px\)\)\)/, 'the fallback is the same calculation');
  assert.doesNotMatch(stage, /64px/, 'the stale 64px fallback is gone');
  assert.doesNotMatch(ws, /64px/);
});

await test('2. the environment does not scroll on the desktop', () => {
  const stage = read('src/components/trace/stage.css');
  const captureRule = stage.slice(stage.indexOf('[data-stage="capture"]') - 200, stage.indexOf('[data-stage="capture"]') + 200);
  assert.match(captureRule, /max-width: 900px/, 'capture scroll is a mobile-only behaviour');
  const fit = read('src/components/trace/capture-fit.css');
  assert.match(fit, /min-width: 901px[\s\S]*data-stage="capture"\]\s*\{\s*overflow:\s*hidden/, 'desktop capture does not scroll');
  assert.match(fit, /\.ai-narration\s*\{[^}]*overflow-y:\s*auto/, 'a long narration scrolls itself, it is not clipped');
  assert.match(read('src/components/trace/ActiveInvestigation.jsx'), /capture-fit\.css/);
});

// --- 3. TRACE panel contract ------------------------------------------------
await test('3. the panel takes no unused live prop and answers four questions', () => {
  const panel = read('src/components/trace/workspace/TraceIntelligencePanel.jsx');
  assert.doesNotMatch(panel, /context, live,/, 'no unused live prop');
  assert.match(panel, /read\.alternative/, 'another explanation is stated');
  assert.match(panel, /read\.verify/, 'what can be verified is stated');
  assert.match(panel, /context\?\.overview/, 'the panel explains an Overview selection');
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.doesNotMatch(workspace, /live=\{live\}/, 'the workspace does not forward it');
  assert.match(workspace, /live\?\.stats/, 'live narration still feeds the collapsed peek');
});

// --- 4. Diagnostics ---------------------------------------------------------
await test('4. diagnostics measure the active layer, both controls and every edge', () => {
  const diag = read('src/components/trace/workspace/LayoutDiagnostics.jsx');
  assert.match(diag, /data-active="true"/, 'the active presentation is the one measured');
  assert.match(diag, /\.ai-controls button/, 'capture controls are measured');
  assert.match(diag, /\.ws-bar-actions button/, 'workspace controls are measured');
  assert.match(diag, /parent:\$\{nameOf\(parent\)\}/, 'clipping against a parent container is reported');
  for (const edge of ['top', 'left', 'right', 'bottom']) assert.match(diag, new RegExp(`'${edge}'`), `${edge} edge`);
  assert.match(diag, /bodyPercentOfViewport/);
  assert.match(diag, /bodyPercentOfFrame/);
});

// --- 5. Value movement ------------------------------------------------------
const totals = {
  receivedUsd: 1000, netOutUsd: 2500, netDrainedUsd: 1500, grossUsd: 3500,
  churnUsd: 0, pricedCount: 4, unpricedCount: 2, inCount: 2, outCount: 3,
};

await test('5. value movement reads the existing priced totals', () => {
  const value = mod.overviewValue({ totals, summary: { toExchangesUsd: 900, toBridgesUsd: 100, pricedCount: 4, unpricedCount: 2 } });
  assert.equal(value.received, 1000);
  assert.equal(value.sent, 2500);
  assert.equal(value.net, 1500);
  assert.equal(value.exchanges, 900);
  assert.equal(value.bridges, 100);
  assert.equal(value.coverage, 66.67, 'coverage is priced over priced + unpriced, decimals kept');
  assert.equal(value.comparable, 3500, 'shares use the priced total as their denominator');
});

await test('6. an investigation with no pricing states nothing in dollars', () => {
  const value = mod.overviewValue({ totals: null, summary: null });
  assert.equal(value.received, null);
  assert.equal(value.sent, null);
  assert.equal(value.coverage, null);
  assert.match(read('src/components/trace/overview/ValueMovementChart.jsx'), /No transfer has been priced yet/);
});

// --- 7. Counterparties ------------------------------------------------------
const entries = [
  { counterparty: 'EXCHANGE', inbound: false, usd: 2000, token: 'USDC', units: '2000000000', decimals: 6, time: 100, signature: 's1' },
  { counterparty: 'EXCHANGE', inbound: false, usd: 500, token: 'USDC', units: '500000000', decimals: 6, time: 200, signature: 's2' },
  { counterparty: 'PEER', inbound: true, usd: 1000, token: 'SOL', units: '10000000000', decimals: 9, time: 150, signature: 's3' },
  { counterparty: 'UNPRICED', inbound: true, usd: null, token: 'BONK', units: '900000000000', decimals: 5, time: 160, signature: 's4' },
];

await test('7. ranked counterparties share one denominator and keep tokens apart', () => {
  const value = mod.overviewValue({ totals, summary: null });
  const rows = mod.overviewCounterparties(entries, value, labelFor);
  assert.equal(rows[0].address, 'EXCHANGE', 'the largest priced counterparty ranks first');
  assert.equal(rows[0].usd, 2500);
  assert.equal(rows[0].count, 2, 'frequency is the number of transfers');
  assert.equal(rows[0].label, 'Known exchange');
  assert.equal(rows[0].share, Math.round((2500 / 3500) * 100));
  assert.equal(rows[0].tokens[0].symbol, 'USDC');
  const peer = rows.find(row => row.address === 'PEER');
  assert.equal(peer.share, Math.round((1000 / 3500) * 100));
  assert.equal(peer.direction, 'in');
  const unpriced = rows.find(row => row.address === 'UNPRICED');
  assert.equal(unpriced.usd, 0, 'an unpriced transfer never becomes a dollar figure');
  assert.equal(unpriced.unpriced, 1);
  assert.equal(unpriced.tokens[0].symbol, 'BONK', 'its token amount is still reported in its own unit');
});

// --- 8. Activity ------------------------------------------------------------
await test('8. activity is bucketed per day with both directions', () => {
  const days = mod.overviewActivity(entries, 'utc');
  assert.equal(days.length, 1, 'one day holds these transfers');
  assert.equal(days[0].inCount, 2);
  assert.equal(days[0].outCount, 2);
  assert.equal(days[0].outUsd, 2500);
});

// --- 9. Signals -------------------------------------------------------------
await test('9. signals appear only when the evidence supports them', () => {
  const value = mod.overviewValue({ totals, summary: { toExchangesUsd: 900 } });
  const rows = mod.overviewCounterparties(entries, value, labelFor);
  const full = mod.overviewSignals({
    value, counterparties: rows, gaps: [{ seconds: 600 }], poisoning: 2, deposits: [{ address: 'd' }],
    bridged: [{ enrichment: 'pending' }], repeated: 2, concentration: { token: 'USDC', share: 71 }, largest: null, dayCount: 1,
  });
  assert.ok(full.signals.length > 0);
  assert.ok(full.signals.every(signal => signal.text && signal.module), 'every signal names its evidence');
  assert.ok(full.signals.some(signal => /unresolved/.test(signal.text)), 'an unresolved destination is stated');
  const empty = mod.overviewSignals({ value: mod.overviewValue({ totals: null }), counterparties: [], gaps: [], poisoning: 0, deposits: [], bridged: [], repeated: 0, concentration: null, largest: null, dayCount: 0 });
  assert.equal(empty.signals.length, 0, 'no signal is invented to fill the space');
  assert.ok(empty.unknown.length > 0, 'what cannot be said is stated instead');
});

// --- 10. Brief --------------------------------------------------------------
await test('10. the brief is at most four sentences from real figures', () => {
  const value = mod.overviewValue({ totals, summary: null });
  const rows = mod.overviewCounterparties(entries, value, labelFor);
  const lines = mod.overviewSentences({
    value, counterparties: rows, pages: 3, unknown: ['One transfer has no price point.'],
    metrics: { subjectTransactions: 4 },
    largest: { usd: 2000, inbound: false, counterparty: 'EXCHANGE', label: 'Known exchange', token: 'USDC' },
  });
  assert.ok(lines.length >= 2 && lines.length <= 4);
  assert.match(lines[0], /4 transactions across 3 retrieved pages/);
  assert.match(lines.join(' '), /Known exchange/);
  assert.ok(lines.some(line => /no price point/.test(line)), 'an unknown is part of the brief');
});

// --- 11. Overview composition ----------------------------------------------
await test('11. the Overview is a dashboard, not a second report', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /OverviewDashboard/, 'the summary module renders the dashboard');
  assert.match(report, /Full findings and chronology/, 'the original details stay one click away');
  assert.match(report, /TraceFindings findings=\{findings\}/, 'the findings are still rendered');
  assert.match(report, /WalletChronology/, 'the chronology is still rendered');
  const dash = read('src/components/trace/overview/OverviewDashboard.jsx');
  for (const part of ['OverviewBrief', 'ValueMovementChart', 'CounterpartyBars', 'ActivityChart', 'SignalList']) {
    assert.ok(dash.includes(part), `${part} is composed`);
  }
  assert.doesNotMatch(dash, /KpiStrip|ws-kpis/, 'the KPI strip is never repeated');
  assert.match(dash, /data-compact/, 'a small investigation adapts the layout');
});

await test('12. Overview selection updates TRACE and can open its evidence', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /overviewPick/, 'the pick is published to TRACE');
  assert.match(report, /overview: overviewPick \?/, 'the panel receives it as context');
  assert.match(report, /onWallet=\{pickAddress\}/, 'selecting a counterparty selects it in TRACE');
  assert.match(report, /onEvidence=\{focusWallet\}/, 'and can open its evidence');
  assert.match(report, /onModule=\{focusSection\}/, 'an evidence action opens the module that holds it');
});

// --- 13. Preservation -------------------------------------------------------
await test('13. pricing requests and calculations are untouched', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  const calls = report.match(/getValueMoved\(\{/g) ?? [];
  assert.equal(calls.length, 1, 'one pricing read, unchanged');
  const model = read('src/lib/overview-model.js');
  assert.doesNotMatch(model, /fetch\(|invoke\(|base44\./, 'the Overview issues no request of its own');
  assert.doesNotMatch(model, /price_usd|value_usd/, 'it never recomputes a price');
});

const failed = results.filter(([ok]) => !ok);
for (const [ok, name, message] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      ${message}`}`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exitCode = 1;