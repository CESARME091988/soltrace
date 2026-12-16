// Executable checks for Phase 2.3: no outer scrolling, readable KPI figures, one
// persistent stage, the completed-investigation briefing and the mobile sheet.
// Run with: node tests/phase23.test.mjs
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
export { kpiItems, KPI_PRIMARY } from '@/components/trace/workspace/kpi-items';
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
const item = (items, label) => items.find(([name]) => name === label);

const metrics = {
  pages: 4, budget: 200, remaining: 0, transactions: 12, legs: 15,
  counterparties: 5, addresses: 9, assets: 2, allAssets: 3,
  bridgeTransfers: 2, bridgeResolved: 1, bridgeUnresolved: 1, bridgePrograms: 3, repeated: 2,
};
const priced = { summary: { totalUsd: 1000, pricedCount: 8, unpricedCount: 2, toExchangesUsd: 50, toBridgesUsd: 100 },
  totals: { grossUsd: 1000, netMovedUsd: 400, exitedUsd: 250, exitedBridgesUsd: 100, exitedExchangesUsd: 50, exitedCounterpartiesUsd: 100, pricedCount: 8, unpricedCount: 2 } };

// --- 1. Nothing is rendered under the workstation --------------------------
await test('1. the workstation is never followed by navigation links', () => {
  const saved = read('src/components/trace/SavedInvestigation.jsx');
  assert.doesNotMatch(saved, /<nav/, 'no nav below the full-height frame');
  assert.doesNotMatch(saved, /hash=/, 'no index links under the frame');
  const nav = read('src/components/trace/InvestigationNav.jsx');
  assert.match(nav, /hash="investigation-history"/);
  assert.match(nav, /hash="shared-investigations"/);
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.match(workspace, /ws-bar-more/, 'the links live in the bar menu');
  assert.match(workspace, /InvestigationNav/);
  const active = read('src/components/trace/ActiveInvestigation.jsx');
  assert.match(active, /InvestigationNav/, 'the environment carries them inside its own frame');
});

await test('1b. the frame measures itself once, without chasing scroll', () => {
  const hook = read('src/hooks/useAvailableHeight.js');
  assert.match(hook, /ResizeObserver/);
  assert.doesNotMatch(hook, /addEventListener\('scroll'/, 'no scroll listener recalculates the frame');
  assert.match(hook, /requestAnimationFrame/);
  const stage = read('src/components/trace/stage.css');
  assert.match(stage, /\.trace-stage\s*\{[^}]*height:\s*var\(--ws-h/);
  assert.match(stage, /\.trace-stage-layer\s*\{[^}]*position:\s*absolute/);
  assert.doesNotMatch(stage, /(html|body)\s*\{[^}]*overflow:\s*hidden/, 'content is never hidden globally');
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /useAvailableHeight\(stageRef\)/);
});

// --- 2. KPI figures stay readable -----------------------------------------
await test('2. every KPI has a short label and a full accessible name', () => {
  const items = mod.kpiItems(metrics, priced);
  const short = items.map(([label]) => label);
  for (const label of ['Pages', 'Transactions', 'Direct wallets', 'Assets', 'Bridge calls', 'Bridge transfers', 'Gross flow', 'Net movement', 'Exits', 'Price coverage']) {
    assert.ok(short.includes(label), `${label} is a visible heading`);
  }
  for (const [, , , full] of items) assert.ok(full && full.length > 0, 'each tile carries its full label');
  assert.equal(item(items, 'Direct wallets')[3], 'Direct counterparties');
  assert.equal(item(items, 'Pages')[3], 'Pages retrieved');
  assert.equal(item(items, 'Exits')[3], 'Classified exits');
  assert.ok(short.every(label => label.length <= 16), 'no heading is long enough to truncate');
});

await test('2b. the strip keeps every figure and folds only the value ones', () => {
  const strip = read('src/components/trace/workspace/KpiStrip.jsx');
  assert.match(strip, /title=\{`\$\{full\}/, 'the full label is the tooltip');
  assert.match(strip, /aria-label=\{full\}/, 'the full label is the accessible name');
  assert.match(strip, /KPI_PRIMARY/, 'the primary figures always show');
  assert.match(strip, /More figures/, 'the rest fold behind a control');
  assert.match(strip, /data-secondary/, 'the folded tiles are rendered, never dropped');
  const css = read('src/components/trace/workspace/workspace.css');
  assert.match(css, /\.ws-kpis-wrap:not\(\[data-expanded\]\) \.ws-kpi\[data-secondary\]\s*\{\s*display:\s*none/);
  assert.match(css, /@media \(max-width: 1400px\)/, 'folding starts where the tiles stop fitting');
  assert.doesNotMatch(css, /\.ws-kpi dt\s*\{[^}]*text-overflow:\s*ellipsis/, 'headings wrap or fit, they are not cut off');
  assert.match(css, /\.ws-kpi dd\s*\{[^}]*tabular-nums/);
});

// --- 3. One stage, two presentations --------------------------------------
await test('3. both presentations stay mounted and only the active one takes input', () => {
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /className="trace-stage"/);
  assert.equal((run.match(/trace-stage-layer/g) ?? []).length, 2, 'the environment and the workspace are both layers');
  assert.doesNotMatch(run, /exploring\s*\?\s*<InvestigationWorkspace/, 'the workspace is not conditionally unmounted');
  assert.match(run, /workspaceReady = workspaceMounted \|\| stage !== 'capture'/, 'once opened, the workspace is kept');
  assert.doesNotMatch(run, /setWorkspaceMounted\(false\)/, 'nothing puts it back to unmounted');
  const stage = read('src/components/trace/stage.css');
  assert.match(stage, /\[data-active="true"\]\s*\{[^}]*opacity:\s*1/);
  assert.match(stage, /visibility:\s*hidden/, 'the inactive layer keeps its layout instead of unmounting');
  assert.match(stage, /prefers-reduced-motion/, 'the transition respects reduced motion');
});

// --- 4. Drafts, wallets and graph selections survive a switch -------------
await test('4. unsaved drafts and selections live in the report that never unmounts', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  for (const state of ['const [caseDraft, setCaseDraft]', 'const [peer, setPeer]', 'const [filament, setFilament]', 'const [transfer, setTransfer]', 'const [valueFilter, setValueFilter]']) {
    assert.ok(report.includes(state), `${state} stays in the mounted report`);
  }
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.equal((workspace.match(/<TraceReport/g) ?? []).length, 1);
  assert.doesNotMatch(workspace, /<TraceReport[^>]*key=/, 'no key rebuilds the report');
  assert.match(workspace, /onSelection=\{publishSelection\}/, 'the selected wallet reaches the panel');
  assert.match(report, /setPeer\(/);
  assert.match(report, /setFilament\(/);
});

await test('4b. returning to the visualization only changes the stage', () => {
  const run = read('src/components/trace/TraceRun.jsx');
  const handler = run.match(/onReturnToVisualization=\{([^}]*)\}/)[1];
  assert.equal(handler.trim(), "() => setStage('capture')");
  assert.doesNotMatch(handler, /resume|start\(|refetch|invalidate/);
});

// --- 5. Investigation isolation -------------------------------------------
await test('5. one investigation never shows another one’s state', () => {
  const route = read('src/routes/_authed/trace.$investigationId.jsx');
  assert.match(route, /<SavedInvestigation key=\{investigationId\}/, 'the run is rebuilt when the identity changes');
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /<TraceReportContent key=\{props\.view\.root\}/, 'the report is rebuilt when the traced wallet changes');
  assert.match(read('src/components/trace/workspace/InvestigationWorkspace.jsx'), /<ShareReport key=\{view\.root\}/);
});

// --- 6. Mobile sheet -------------------------------------------------------
await test('6. TRACE starts collapsed below the wide layout and never covers the network', () => {
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.match(workspace, /matchMedia\('\(max-width: 1240px\)'\)\.matches\) setPanelOpen\(false\)/);
  const css = read('src/components/trace/workspace/workspace.css');
  assert.match(css, /\.ws-panel\s*\{[^}]*display:\s*none/, 'closed on desktop until opened');
  assert.match(css, /\.ws-inv\[data-panel\] \.ws-panel\s*\{\s*display:\s*flex/);
  assert.match(css, /transform:\s*translateY\(calc\(100% - 58px\)\)/, 'collapsed the sheet keeps one row');
  assert.match(css, /\.ws-panel-peek\s*\{\s*display:\s*block/, 'the peek row carries the observation');
  const panel = read('src/components/trace/workspace/TraceIntelligencePanel.jsx');
  assert.match(panel, /ws-panel-peek/);
  assert.match(panel, /Minimize TRACE panel|Open TRACE intelligence/, 'accessible controls');
  assert.match(workspace, /ws-panel-open/, 'the desktop strip reopens it');
});

// --- 7. No repeated work on navigation ------------------------------------
await test('7. repeated navigation issues no new report, crawler or pricing request', () => {
  const run = read('src/components/trace/TraceRun.jsx');
  assert.doesNotMatch(run, /key=\{stage\}/, 'the stage is not used as a remount key');
  assert.match(run, /const \[priced, setPriced\]/, 'pricing is held once for both presentations');
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.doesNotMatch(workspace, /useQuery\(/, 'the workspace starts no requests of its own');
  const report = read('src/components/trace/TraceReport.jsx');
  assert.equal((report.match(/useQuery\(/g) ?? []).length, (report.match(/staleTime:/g) ?? []).length, 'every report query is cached');
});

// --- 8. TRACE after returning ---------------------------------------------
await test('8. TRACE keeps its context after the reader returns to the workspace', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  const publish = report.indexOf('onGuideContext?.(guideContext)');
  const moduleView = report.indexOf('const shown = modules.map');
  assert.ok(publish > 0 && moduleView > publish, 'the context is published before the module view returns');
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.match(workspace, /onGuideContext=\{publishContext\}/);
  assert.match(workspace, /sameContext/, 'an unchanged context is not republished');
});

// --- 9. The completed investigation --------------------------------------
await test('9. the completed introduction is evidence, not a count of transactions', () => {
  const brief = mod.completionBriefing({ metrics, priced });
  assert.match(brief.headline, /5 counterparties exchanged transfers/, 'movement is called movement');
  assert.doesNotMatch(brief.headline, /traded/, 'a transfer is not a trade');
  assert.ok(brief.lines.some(line => /more than one transfer/.test(line)), 'a repeated counterparty is reported');
  assert.ok(brief.lines.some(line => /bridge/.test(line)), 'a bridge transfer is reported');
  assert.ok(brief.lines.some(line => /Historical pricing/.test(line)), 'pricing is reported when it exists');
});

await test('9b. only the actions the evidence supports are offered', () => {
  const rich = mod.completionBriefing({ metrics, priced });
  const ids = rich.actions.map(action => action.id);
  for (const id of ['walk', 'network', 'money', 'transactions', 'bridges', 'pricing', 'unknown', 'report']) {
    assert.ok(ids.includes(id), `${id} is offered when its evidence exists`);
  }
  const bare = mod.completionBriefing({ metrics: { pages: 1, transactions: 1, counterparties: 0, assets: 0 }, priced: null });
  const bareIds = bare.actions.map(action => action.id);
  assert.ok(!bareIds.includes('bridges'), 'no bridge action without a bridge transfer');
  assert.ok(!bareIds.includes('money'), 'no money action without pricing');
  assert.ok(!bareIds.includes('network'), 'no network action without a counterparty');
  assert.ok(bareIds.includes('unknown') && bareIds.includes('report'), 'the neutral actions remain');
  assert.equal(bare.lines.length, 0, 'nothing is invented when the pages show nothing');
});

await test('9c. the environment renders the briefing and its actions', () => {
  const active = read('src/components/trace/ActiveInvestigation.jsx');
  assert.match(active, /completionBriefing/);
  assert.match(active, /ai-brief-actions/);
  assert.match(active, /onModule\(action\.module\)/);
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /setFocusModule\(moduleId\)/, 'the action names the module before the workspace exists');
  assert.match(read('src/components/trace/workspace/InvestigationWorkspace.jsx'), /focusModule/);
});

let failed = 0;
for (const [ok, name, message] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      ${message}`}`);
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (failed) process.exit(1);