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
export { kpiPrimary, kpiSecondary } from '@/components/trace/workspace/kpi-items';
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
  assert.match(nav, /to="\/intelligence"/);
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.match(workspace, /ws-bar-more/, 'the links live in the bar menu');
  assert.match(workspace, /InvestigationNav/);
  const shell = read('src/components/app/AppShell.jsx');
  assert.match(shell, /isWorkstation/, 'the investigation has its own chrome mode');
  assert.match(read('src/components/app/GlobalTopBar.jsx'), /<InvestigationNav className="st-invnav"/, 'the links sit in the one compact chrome row');
  const active = read('src/components/trace/ActiveInvestigation.jsx');
  assert.doesNotMatch(active, /InvestigationNav/, 'the environment no longer repeats them under the frame');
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
await test('2. the strip prints seven scoped figures, each with a full name', () => {
  const items = mod.kpiPrimary(metrics, priced);
  const labels = rows(items).map(([label]) => label);
  for (const label of ['Transactions', 'Direct wallets', 'Assets', 'Gross transfer volume', 'Net outflow', 'Classified outbound value', 'Price coverage']) {
    assert.ok(labels.includes(label), `${label} is a visible heading`);
  }
  for (const [, , , full] of rows(items)) assert.ok(full && full.length > 0, 'each figure carries its full label');
  assert.equal(item(items, 'Direct wallets')[3], 'Direct counterparties');
  assert.equal(item(items, 'Transactions')[3], 'Subject transactions: the ones involving this wallet');
  assert.match(item(items, 'Classified outbound value')[3], /retained counterparties/);
  // A heading longer than its column used to be clipped with an ellipsis, which
  // hid part of the name. The strip wraps instead, so every heading stays
  // readable in full, and the full label is also its accessible name.
  const css = read('src/components/trace/workspace/workspace.css');
  const heading = css.match(/\.ws-kpi dt\s*\{[^}]*\}/)?.[0] ?? '';
  assert.match(heading, /white-space:\s*normal/, 'headings wrap rather than clip');
  assert.doesNotMatch(heading, /text-overflow:\s*ellipsis/, 'no heading is truncated');
  const strip = read('src/components/trace/workspace/KpiStrip.jsx');
  assert.match(strip, /aria-label=\{item\.full\}/, 'the full label is the accessible name');
});

await test('2b. the rest of the figures live in one details disclosure', () => {
  const secondary = rows(mod.kpiSecondary(metrics, priced, { text: 'Saved 4 pages' })).map(([label]) => label);
  for (const label of ['Pages retrieved', 'Retrieved transactions', 'Detected bridge transfers', 'Resolved destinations', 'Unresolved destinations', 'Trace depth', 'Page budget', 'Checkpoint']) {
    assert.ok(secondary.includes(label), `${label} is still available`);
  }
  const strip = read('src/components/trace/workspace/KpiStrip.jsx');
  assert.match(strip, /aria-label=\{item\.full\}/, 'the full label is the accessible name');
  assert.match(strip, /Investigation details/, 'the secondary figures sit behind a disclosure');
  assert.match(strip, /kpiSecondary/);
  const css = read('src/components/trace/workspace/workspace.css');
  assert.match(css, /\.ws-kpi \+ \.ws-kpi\s*\{\s*border-left/, 'separators, not ten floating cards');
  assert.match(css, /\.ws-kpi dd\s*\{[^}]*tabular-nums/);
  assert.match(css, /\.ws-kpis-details/, 'the disclosure has its own layout');
  assert.doesNotMatch(css, /\.ws-kpi\s*\{[^}]*border:\s*1px solid rgba\(56, 189, 248/, 'no card chrome around each figure');
});

await test('2c. an unavailable price prints a dash, never a zero', () => {
  const empty = mod.kpiPrimary(metrics, null);
  const byId = id => empty.find(entry => entry.id === id);
  for (const id of ['gross', 'net', 'exits']) {
    assert.equal(byId(id).value, '—', `${id} is unavailable, not zero`);
  }
  assert.equal(byId('coverage').value, '—');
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
  assert.match(css, /\.ws-inv:not\(\[data-panel\]\) \.ws-main\s*\{\s*grid-template-columns:\s*180px minmax\(0, 1fr\) 44px/, 'collapsed it keeps a narrow strip, not a floating button');
  assert.match(css, /\.ws-panel:not\(\[data-open\]\)\s*\{[^}]*align-items:\s*center/, 'the strip is the panel itself');
  assert.match(css, /transform:\s*translateY\(calc\(100% - 56px\)\)/, 'collapsed the mobile sheet keeps one row');
  assert.match(css, /\.ws-panel-peek\s*\{\s*display:\s*block/, 'the peek row carries the observation');
  const panel = read('src/components/trace/workspace/TraceIntelligencePanel.jsx');
  assert.match(panel, /ws-panel-peek/);
  assert.match(panel, /Minimize TRACE panel|Open TRACE intelligence/, 'accessible controls');
  assert.doesNotMatch(workspace, /ws-panel-open/, 'no second control duplicates the panel toggle');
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