// Executable checks for Phase 2.2.1: the run's real initialization, capture
// status and persistence, the canonical KPI figures, one bridge scope, a TRACE
// context that follows the evidence, and evidence actions that open modules.
// Run with: node tests/phase221.test.mjs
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

const entry = `
export * from '@/lib/workspace-state';
export * from '@/lib/trace-metrics';
export { MODULES, moduleForSection } from '@/components/trace/workspace/modules';
export { kpiPrimary, kpiSecondary } from '@/components/trace/workspace/kpi-items';
export { bridgeHops } from '@/lib/bridge-hops';
export { formatUsd, poisoning, withoutRows } from '@/lib/trace-insights';
export { RELAY_DEPOSITORY } from '@/lib/bridges';
`;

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
// Figures are objects now; the checks still read them as [label, value, note, full].
const rows = items => items.map(entry => (Array.isArray(entry) ? entry : [entry.label, entry.value, entry.note ?? '', entry.full ?? entry.label]));
const item = (items, label) => rows(items).find(([name]) => name === label);
// Financial assertions read the figure's stable id, so renaming a heading can
// never hide a wrong number, and a right number can never hide a missing name.
const byId = (items, id) => items.find(entry => entry.id === id);

const ROOT = 'ROOT';
const relayRow = sig => ({
  sig, time: 100, failed: false, programs: [mod.RELAY_DEPOSITORY],
  transfers: [{ a: ROOT, b: 'DEST', token: 'USDC', units: '5000000', decimals: 6 }],
});
const relayView = { root: ROOT, pages: 2, budget: 200, remaining: 0, rows: [relayRow('S1'), relayRow('S2')] };
const quietView = { root: ROOT, pages: 1, budget: 200, remaining: 0, rows: [{ sig: 'S0', time: 1, failed: false, programs: [], transfers: [{ a: 'PEER', b: ROOT, token: 'SOL', units: '1000000000', decimals: 9 }] }] };
const totals = {
  grossUsd: 1000, netMovedUsd: 400, exitedUsd: 250,
  exitedBridgesUsd: 100, exitedExchangesUsd: 50, exitedCounterpartiesUsd: 100,
  pricedCount: 8, unpricedCount: 2,
};
const summary = { totalUsd: 1000, pricedCount: 8, unpricedCount: 2, toExchangesUsd: 50, toBridgesUsd: 100 };

// --- 1. A new saved run starts in the capture environment -------------------
await test('1. saved=true with fresh=true initialises into CAPTURING, never the workspace', () => {
  const stage = mod.initialStage({ fresh: true, saved: true });
  assert.equal(stage, 'capture', 'a newly created investigation is capturing');
  assert.equal(mod.presentationFor({ stage, pages: 0, busy: true }), 'INITIALIZING');
  assert.equal(mod.presentationFor({ stage, pages: 1, busy: true }), 'CAPTURING');
  assert.match(read('src/components/trace/TraceRun.jsx'), /useState\(\(\) => initialStage\(\{ fresh, saved \}\)\)/);
});

// --- 2. Finishing never moves the reader ------------------------------------
await test('2. a run that finishes stays COMPLETE with its environment on screen', () => {
  const settled = mod.presentationFor({ stage: 'capture', pages: 1, busy: false, remaining: 0 });
  assert.equal(settled, 'COMPLETE');
  for (let render = 0; render < 3; render += 1) {
    assert.equal(mod.presentationFor({ stage: 'capture', pages: 1, busy: false, remaining: 0 }), 'COMPLETE');
  }
  const run = read('src/components/trace/TraceRun.jsx');
  assert.equal((run.match(/setStage\('workspace'\)/g) ?? []).length, 3, 'only explicit actions open the workspace, never a finishing capture');
  assert.match(run, /onExplore=\{\(\) => setStage\('workspace'\)\}/);
  assert.match(run, /onOpenResults=\{\(\) => \{[^}]*setStage\('workspace'\)/, 'the cinematic offers the results explicitly');
});

// --- 3. Reopening an existing investigation ---------------------------------
await test('3. a reopened completed investigation opens in the workspace', () => {
  const stage = mod.initialStage({ fresh: false, saved: true });
  assert.equal(stage, 'workspace');
  assert.equal(mod.presentationFor({ stage, pages: 9, busy: false, remaining: 0 }), 'EXPLORING');
});

// --- 4. Paused inside the workspace -----------------------------------------
await test('4. a paused run reads as paused whichever module is open, and can resume', () => {
  const paused = mod.captureStatus({ busy: false, stopped: false, remaining: 3, pages: 4 });
  assert.equal(paused.state, 'paused');
  assert.equal(paused.label, 'Paused');
  const stopped = mod.captureStatus({ busy: false, stopped: true, remaining: 0, pages: 4 });
  assert.equal(stopped.label, 'Stopped');
  const capturing = mod.captureStatus({ busy: true, pages: 4 });
  assert.equal(capturing.label, 'Retrieving pages');
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.match(workspace, /data-state=\{capture\.state\}>\{capture\.label\}/, 'the pill prints the run status, not the presentation');
  assert.doesNotMatch(workspace, /presentation === 'PAUSED'/);
  assert.match(workspace, /onResume/, 'resume stays reachable from the workspace');
  assert.match(workspace, /onPause/);
  assert.match(workspace, /onStop/);
});

// --- 5. Selecting another wallet --------------------------------------------
await test('5. a wallet selection changes TRACE even when no count moves', () => {
  const base = { wallet: ROOT, pages: 2, transactions: 5, focused: { address: 'A', in: 1, out: 0, label: '' }, selection: null, zone: 'utc', day: null };
  assert.equal(mod.sameContext(base, { ...base }), true);
  assert.equal(mod.sameContext(base, { ...base, focused: { address: 'B', in: 2, out: 0, label: '' } }), false);
  assert.equal(mod.sameContext(base, { ...base, zone: 'local' }), false);
  assert.equal(mod.sameContext(base, { ...base, day: '2026-12-01' }), false);
  assert.equal(mod.sameContext(base, { ...base, transfer: { signature: 'S1', legId: 'S1:0' } }), false);
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.match(workspace, /sameContext/, 'the publishers compare the whole context');
  assert.doesNotMatch(workspace, /previous\.wallet === next\.wallet && previous\.pages/, 'page counts alone are not the comparison');
  const report = read('src/components/trace/TraceReport.jsx');
  for (const field of ['day:', 'zone,', 'transfer:', 'bridges: bridgeSummary']) {
    assert.ok(report.includes(field), `the context publishes ${field}`);
  }
});

// --- 6. Pricing that arrives after completion -------------------------------
await test('6. historical pricing updates the KPI figures and the narration', () => {
  const metrics = mod.traceMetrics(relayView, { bridged: mod.bridgeHops(relayView) });
  const before = mod.kpiPrimary(metrics, { summary, totals: null });
  const after = mod.kpiPrimary(metrics, { summary, totals });
  assert.equal(byId(before, 'net').value, '—', 'no net figure before the analytics exist');
  assert.equal(byId(after, 'net').value, mod.formatUsd(totals.netMovedUsd), 'a positive net figure reads as an outflow');
  assert.equal(byId(after, 'gross').value, mod.formatUsd(totals.grossUsd));
  // The heading is asserted beside the figure, separately: the two can never
  // stand in for each other.
  assert.equal(byId(after, 'gross').label, 'Gross transfer volume');
  assert.equal(byId(after, 'net').label, 'Net outflow');
  const contextBefore = { wallet: ROOT, priced: null, bridges: { detected: 2, resolved: 0, unresolved: 2 } };
  const contextAfter = { ...contextBefore, priced: { totalUsd: 1000 } };
  assert.equal(mod.sameContext(contextBefore, contextAfter), false, 'TRACE is republished when pricing lands');
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /totals: priced\.analytics\?\.totals \?\? null/, 'the strip reads the payload the value card prints');
  assert.match(report, /onLive\?\.\(liveLine\)/);
});

// --- 7. Two Relay transfers across equivalent scopes ------------------------
await test('7. two detected Relay bridge transfers count as two everywhere', () => {
  const hops = mod.bridgeHops(relayView);
  assert.equal(hops.length, 2);
  assert.ok(hops.every(hop => hop.bridgeId === 'relay'));
  const runScope = mod.traceMetrics(relayView, { bridged: hops });
  assert.equal(runScope.bridgeTransfers, 2);
  // The report's own path: poisoning exclusions first, then the same detector.
  const hidden = mod.poisoning(relayView).hidden;
  const reportScope = mod.traceMetrics(mod.withoutRows(relayView, hidden), { bridged: mod.bridgeHops(mod.withoutRows(relayView, hidden), { hidden }) });
  assert.equal(reportScope.bridgeTransfers, 2);
  assert.equal(reportScope.bridgePrograms, 2, 'the two measurements stay distinct');
  const quiet = mod.traceMetrics(quietView);
  assert.equal(quiet.bridgeTransfers, 0);
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /traceMetrics\(clean, \{ bridged: bridgeRecords \}\)/, 'the run supplies the detected records on the same cleaned scope the report uses');
  assert.doesNotMatch(run, /bridges:\s*0/);
});

// --- 8. Classified exits ----------------------------------------------------
await test('8. classified exits match ValueMovedCard, retained counterparties included', () => {
  const items = mod.kpiPrimary(mod.traceMetrics(relayView), { summary, totals });
  const exits = byId(items, 'exits');
  assert.equal(exits.value, mod.formatUsd(totals.exitedUsd));
  assert.notEqual(exits.value, mod.formatUsd(totals.exitedBridgesUsd + totals.exitedExchangesUsd));
  assert.match(exits.full, /retained counterparties/);
  assert.equal(exits.label, 'Classified outbound value');
});

// --- 9. Net movement --------------------------------------------------------
await test('9. net movement is the analytics total, not a new calculation', () => {
  const items = mod.kpiPrimary(mod.traceMetrics(relayView), { summary, totals });
  const net = byId(items, 'net');
  assert.equal(net.value, mod.formatUsd(totals.netMovedUsd));
  assert.match(net.full, /suspected round trips included/, 'the churn inclusion is disclosed in the figure itself');
  assert.match(net.full, /Signed value/, 'the signed value stays available for details and exports');
  // A negative net figure is an inflow: printed unsigned as a direction, with the
  // signed value kept in the full label, never called a loss.
  const inflow = byId(mod.kpiPrimary(mod.traceMetrics(relayView), { summary, totals: { ...totals, netMovedUsd: -250 } }), 'net');
  assert.equal(inflow.label, 'Net inflow');
  assert.equal(inflow.value, mod.formatUsd(250));
  assert.match(inflow.full, /Signed value \u2212\$250\.00/);
  assert.equal(byId(items, 'coverage').value, '80%');
});

// --- 10. TRACE evidence actions --------------------------------------------
await test('10. TRACE evidence actions open the module that holds the evidence', () => {
  const expected = {
    transfers: 'transactions', timeline: 'timeline', bridges: 'crosschain',
    value: 'money', case: 'case', signals: 'signals', counterparties: 'network', report: 'reports',
  };
  for (const [section, moduleId] of Object.entries(expected)) {
    assert.equal(mod.moduleForSection(section)?.id, moduleId, `${section} -> ${moduleId}`);
  }
  assert.equal(mod.moduleForSection('unknown'), null);
  assert.match(read('src/components/trace/TraceReport.jsx'), /soltrace:open-module/);
  assert.match(read('src/components/trace/workspace/InvestigationWorkspace.jsx'), /soltrace:open-module/);
});

// --- 11. Module switches keep the work -------------------------------------
await test('11. switching modules never remounts the report that holds the drafts', () => {
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.equal((workspace.match(/<TraceReport/g) ?? []).length, 1);
  assert.doesNotMatch(workspace, /<TraceReport[^>]*key=/, 'no key forces a remount on module change');
  assert.match(workspace, /modules=\{showDocument \? null : module\.sections\}/);
});

// --- 12. Returning to the visualization ------------------------------------
await test('12. returning to the visualization only changes the stage', () => {
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /onReturnToVisualization=\{\(\) => setStage\('capture'\)\}/);
  const handler = run.match(/onReturnToVisualization=\{([^}]*)\}/)[1];
  assert.doesNotMatch(handler, /resume|start\(|run\(/);
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 4, busy: false, remaining: 0 }), 'COMPLETE');
});

// --- 13. Nothing lost on the way -------------------------------------------
await test('13. every reporting, sharing and export action stays reachable', () => {
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  for (const action of ['ShareReport', "open('reports')", 'Full report', 'toggleFullscreen']) {
    assert.ok(workspace.includes(action), `${action} stays in the workspace`);
  }
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /TraceCaseExport/);
  assert.match(report, /TracePdfDownload/);
  // The index links moved out of the page and into the compact chrome row, so
  // the workstation is never followed by extra navigation.
  const nav = read('src/components/trace/InvestigationNav.jsx');
  assert.match(nav, /hash="investigation-history"/);
  assert.match(nav, /to="\/intelligence"/);
  assert.match(read('src/components/app/AppShell.jsx'), /<InvestigationNav|tokenMenu/);
  const saved = read('src/components/trace/SavedInvestigation.jsx');
  assert.doesNotMatch(saved, /<nav/, 'no navigation is rendered under the workstation');
  assert.doesNotMatch(saved, /Open workspace in a new tab/, 'the legacy duplicate link is gone');
  assert.doesNotMatch(saved, /Keep this tab open/, 'the legacy instruction above the workstation is gone');
});

// --- Checkpoint language ----------------------------------------------------
await test('the checkpoint never claims more than the writes confirmed', () => {
  assert.match(mod.checkpointFor({ retrieved: 5, saved: 0 }).text, /none saved yet/);
  assert.doesNotMatch(mod.checkpointFor({ retrieved: 5, saved: 0 }).text, /saved to this investigation/);
  assert.equal(mod.checkpointFor({ retrieved: 5, pending: 5 }).state, 'saving');
  assert.match(mod.checkpointFor({ retrieved: 5, pending: 5 }).text, /saving/);
  assert.equal(mod.checkpointFor({ retrieved: 5, saved: 3 }).state, 'partial');
  assert.match(mod.checkpointFor({ retrieved: 5, saved: 3 }).text, /3 pages saved, 5 pages retrieved/);
  assert.equal(mod.checkpointFor({ retrieved: 5, saved: 5 }).state, 'saved');
  assert.equal(mod.checkpointFor({ retrieved: 5, saved: 5, failed: true }).state, 'failed');
  assert.match(mod.checkpointFor({ retrieved: 5, saved: 5, failed: true }).text, /save failed/);
  assert.match(read('src/hooks/useTrace.js'), /state: 'failed'/);
  assert.match(read('src/hooks/useTrace.js'), /then\(\(\) => setSaved\(\{ confirmed: j\.pages/);
});

await test('capture status is derived from capture facts only', () => {
  const status = mod.captureStatus({ busy: true, wait: true, pages: 3 });
  assert.equal(status.state, 'capturing');
  assert.match(status.label, /rate limit/);
  assert.equal(mod.captureStatus({ pages: 0 }).state, 'ready');
  assert.equal(mod.captureStatus({ pages: 3 }).state, 'complete');
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /captureStatus\(\{ busy, wait, stopped: !!view\.stopped/);
  assert.doesNotMatch(run, /checkpoint = `/, 'the checkpoint is no longer built from the page count inline');
});

let failed = 0;
for (const [ok, name, message] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n        ${message}`}`);
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);