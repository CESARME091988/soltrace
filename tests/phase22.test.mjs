// Executable checks for Phase 2.2: one viewport, one set of figures, and a
// presentation lifecycle that never ends the investigation on its own.
// Run with: node tests/phase22.test.mjs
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
export * from '@/lib/trace-metrics';
export * from '@/lib/workspace-state';
export { MODULES } from '@/components/trace/workspace/modules';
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

// A wallet with one direct transfer and one transfer between two other wallets.
const view = {
  root: 'ROOT',
  pages: 2,
  budget: 200,
  remaining: 0,
  rows: [{
    sig: 'S1', time: 1, failed: false, programs: [],
    transfers: [
      { a: 'PEER', b: 'ROOT', token: 'SOL', units: '1000000000', decimals: 9 },
      { a: 'PEER', b: 'OTHER', token: 'USDC', units: '1000000', decimals: 6 },
    ],
  }],
};

// --- Shared metrics --------------------------------------------------------
await test('metrics separate direct counterparties from every observed address', () => {
  const metrics = mod.traceMetrics(view);
  assert.equal(metrics.counterparties, 1, 'only PEER touches the investigated wallet');
  assert.equal(metrics.addresses, 2, 'PEER and OTHER both appear in the pages');
  assert.equal(metrics.assets, 1, 'only SOL moved directly');
  assert.equal(metrics.allAssets, 2, 'SOL and USDC both appear');
  assert.equal(metrics.transactions, 1);
  assert.equal(metrics.legs, 1);
});

await test('a transfer between two other wallets is never counted as a direct relationship', () => {
  const metrics = mod.traceMetrics(view);
  assert.ok(![...metrics.peers.keys()].includes('OTHER'));
});

await test('bridge activity is derived from retrieved programs, not hardcoded', () => {
  const quiet = mod.traceMetrics(view);
  assert.equal(quiet.bridgePrograms, 0);
  const withProgram = { ...view, rows: [{ ...view.rows[0], programs: ['wormholecCTPJq5Q4ub2f2nG5k7u9K1j2h3g4f5d6s7a8p9'] }] };
  assert.ok(typeof mod.traceMetrics(withProgram).bridgePrograms === 'number');
});

await test('every metric names its scope', () => {
  assert.equal(mod.SCOPES.counterparties, 'Direct counterparties');
  assert.equal(mod.SCOPES.addresses, 'All observed addresses');
  assert.equal(mod.SCOPES.assets, 'Direct assets');
  assert.equal(mod.SCOPES.allAssets, 'All observed assets');
});

// --- Presentation lifecycle ------------------------------------------------
await test('a finished capture is COMPLETE, never EXPLORING on its own', () => {
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 2, busy: false, remaining: 0 }), mod.PRESENTATION.COMPLETE);
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 2, busy: false, remaining: 0, stopped: false }), 'COMPLETE');
});

await test('only an explicit stage change opens the workspace or the document', () => {
  assert.equal(mod.presentationFor({ stage: 'workspace', pages: 2, busy: false }), 'EXPLORING');
  assert.equal(mod.presentationFor({ stage: 'document', pages: 2, busy: false }), 'DOCUMENT');
});

await test('capture states are distinct and never fabricate progress', () => {
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 0, busy: false }), 'READY');
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 0, busy: true }), 'INITIALIZING');
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 3, busy: true }), 'CAPTURING');
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 3, busy: false, remaining: 4 }), 'PAUSED');
  assert.equal(mod.presentationFor({ stage: 'capture', pages: 3, busy: false, stopped: true }), 'PAUSED');
});

await test('isLive is true only while capture runs', () => {
  assert.equal(mod.isLive('CAPTURING'), true);
  assert.equal(mod.isLive('INITIALIZING'), true);
  assert.equal(mod.isLive('COMPLETE'), false);
  assert.equal(mod.isLive('EXPLORING'), false);
});

await test('the completion introduction uses the real counts', () => {
  const line = mod.completionIntro({ pages: 2, transactions: 15, counterparties: 7, assets: 3 });
  assert.match(line, /15 transactions/);
  assert.match(line, /2 retrieved pages/);
  assert.match(line, /7 counterparties exchanged/);
  assert.doesNotMatch(line, /undefined|NaN/);
});

await test('the introduction never invents a relationship when there is none', () => {
  const line = mod.completionIntro({ pages: 1, transactions: 1, counterparties: 0, assets: 0 });
  assert.match(line, /No direct counterparty/);
});

// --- Wiring assertions -----------------------------------------------------
await test('TraceRun derives presentation from the state machine', () => {
  const source = read('src/components/trace/TraceRun.jsx');
  assert.match(source, /presentationFor\(/);
  assert.match(source, /traceMetrics\(/);
  assert.doesNotMatch(source, /setOpen\(true\)/);
  assert.doesNotMatch(source, /showReport/);
});

await test('the active stage never collapses itself into a summary', () => {
  const source = read('src/components/trace/ActiveInvestigation.jsx');
  assert.doesNotMatch(source, /complete && !expanded/);
  assert.doesNotMatch(source, /flow\.a === view\.root/);
  assert.match(source, /metrics/);
});

await test('one TraceReport instance serves modules and the document', () => {
  const workspace = read('src/components/trace/workspace/InvestigationWorkspace.jsx');
  assert.equal(workspace.match(/<TraceReport/g).length, 1);
  assert.match(workspace, /modules=\{showDocument \? null : module\.sections\}/);
  assert.match(read('src/components/trace/TraceReport.jsx'), /if \(modules\) \{/);
});

await test('the workspace measures the height it actually has', () => {
  const hook = read('src/hooks/useAvailableHeight.js');
  assert.match(hook, /ResizeObserver/);
  assert.match(hook, /getBoundingClientRect/);
  assert.match(hook, /--ws-h/);
  assert.doesNotMatch(hook, /64px/);
});

await test('the shell sizes itself from the measured height, with no global overflow lock', () => {
  const css = read('src/components/trace/workspace/workspace.css');
  assert.match(read('src/components/trace/stage.css'), /\.trace-stage\s*\{[^}]*height:\s*var\(--ws-h/);
  assert.match(css, /\.ws-inv\s*\{[^}]*height:\s*100%/);
  assert.match(css, /min-height:\s*0/);
  assert.match(css, /\.ws-center\s*\{[^}]*overflow:\s*auto/);
  assert.doesNotMatch(css, /(html|body)\s*\{[^}]*overflow:\s*hidden/);
});

await test('the entrance is not wrapped in the report layout', () => {
  const source = read('src/routes/trace.jsx');
  assert.doesNotMatch(source, /className="report rwrap/);
  assert.match(source, /tr-entrance/);
  const css = read('src/components/trace/entrance.css');
  assert.match(css, /\.tr-entrance \.tr-lookup-question\s*\{[^}]*font-size:\s*clamp\(26px/);
  assert.match(css, /max-width:\s*1560px/);
  assert.match(css, /grid-template-columns:\s*minmax\(0, 48fr\) minmax\(0, 52fr\)/);
});

await test('the grid transition overlays the viewport instead of a document wrapper', () => {
  assert.match(read('src/components/trace/phase2.css'), /\.trace-grid-fixed\s*\{[^}]*position:\s*fixed/);
  assert.match(read('src/components/trace/TraceRun.jsx'), /trace-grid-fixed/);
});

await test('every workspace module maps to existing report sections', () => {
  const ids = new Set();
  const report = read('src/components/trace/TraceReport.jsx');
  for (const module of mod.MODULES) {
    assert.ok(module.sections.length > 0, `${module.id} has sections`);
    assert.ok(!ids.has(module.id), `${module.id} is unique`);
    ids.add(module.id);
    for (const section of module.sections) {
      assert.match(report, new RegExp(`id: '${section}'`), `${module.id} -> ${section} exists in the report`);
    }
  }
});

await test('the KPI strip prints each figure once and scoped', () => {
  // The figures and their scopes live in the strip's item builder.
  const strip = read('src/components/trace/workspace/KpiStrip.jsx') + read('src/components/trace/workspace/kpi-items.js');
  assert.match(strip, /Direct counterparties/);
  assert.match(strip, /Direct assets/);
  assert.match(strip, /Pages retrieved/);
  assert.equal((strip.match(/Direct counterparties/g) ?? []).length, 1);
});

let failed = 0;
for (const [ok, name, message] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n        ${message}`}`);
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);