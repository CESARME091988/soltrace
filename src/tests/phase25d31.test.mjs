// Checkpoint 2.5D.3.1 — financial workspace structure, summary, layout, unpriced.
//
// The presentation changed; the financial model did not. Every check here is on a
// computed value or on a structural fact that the build can verify without a
// browser: the summary reads the stored totals verbatim, the bridge figures come
// from the reconciliation, a possible refund never reduces confirmed outstanding,
// and the compact reading never replaces the exact one.
//
// Run with: node --test src/tests/phase25d31.test.mjs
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
    contents: `export * from '@/lib/money-figure';
export * from '@/lib/financial-summary';
export * from '@/lib/bridge-reconciliation';
export * from '@/lib/bridge-hops';
export * from '@/lib/transfer-identity';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const { compactUsd, exactUsd, buildFinancialSummary } = m;
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const near = (actual, expected, tolerance = 0.005) => Math.abs(Number(actual) - expected) <= tolerance;

const TOTALS = {
  // All observed movements, suspected round trips included.
  movedInUsd: 140_760_000,
  movedOutUsd: 1_040_000_000,
  netMovedUsd: 899_240_000,
  // The same movements with suspected round trips removed from both sides. The
  // values are deliberately distinguishable, so a figure read from the wrong
  // basis cannot pass as the right one.
  receivedUsd: 140_700_000,
  netOutUsd: 1_028_000_000,
  netDrainedUsd: 887_300_000,
  // Classified outbound answers its own question and is identical on both bases.
  exitedUsd: 6_090_354.18,
  grossUsd: 1_040_000_000,
  churnUsd: 12_500,
  verifiedFlashLoanUsd: 4_000,
  bridgeRefundedUsd: 0,
  bridgeNetOutstandingUsd: 6_090_354.18,
  bridgeSettledUsd: 0,
  pricedCount: 8,
  unpricedCount: 2,
  unresolvedCount: 1,
  valuationConflictCount: 0,
};

const BRIDGE = {
  verifiedRefundUsd: 0,
  corroboratedRefundUsd: 0,
  possibleRefundUsd: 85_531.95,
  netOutstandingUsd: 6_090_354.18,
  netOutstandingAssumingPossibleUsd: 6_004_822.24,
  settledUsd: 0,
  unresolvedUsd: 63_138.75,
};

const COVERAGE = { success: { percent: 80, text: '8 of 10' } };
const summaryOf = (totals = TOTALS, bridge = BRIDGE, coverage = COVERAGE) => buildFinancialSummary({ totals, bridge, coverage });
const figureById = (summary, id) => [...summary.primary, ...summary.groups.flatMap(group => group.figures)].find(fig => fig.id === id);

// ── 01: compact and exact ─────────────────────────────────

await test('a figure is compact in the main presentation', () => {
  assert.equal(compactUsd(1_040_000_000), '$1.04B');
  assert.equal(compactUsd(140_760_000), '$140.76M');
  assert.equal(compactUsd(6_090_354.18), '$6.09M');
  assert.equal(compactUsd(85_531.95), '$85.53K');
  assert.equal(compactUsd(999), '$999.00');
});

await test('an unavailable value is a dash, a known zero is zero', () => {
  assert.equal(compactUsd(null), '—');
  assert.equal(compactUsd(undefined), '—');
  assert.equal(compactUsd(0), '$0.00');
  assert.equal(compactUsd(0.004), '<$0.01');
  assert.equal(compactUsd(-250), '\u2212$250.00');
});

await test('every figure keeps its exact reading beside the compact one', () => {
  const summary = summaryOf();
  for (const fig of [...summary.primary, ...summary.groups.flatMap(group => group.figures)]) {
    assert.ok(fig.display.length > 0, `${fig.id} prints a reading`);
    assert.ok(fig.exact.length > 0, `${fig.id} keeps its exact reading`);
  }
  assert.equal(figureById(summary, 'exitedUsd').exact, exactUsd(TOTALS.exitedUsd));
  assert.match(figureById(summary, 'exitedUsd').exact, /6,090,354\.18/);
});

// ── 02: the summary reads the stored totals, it never re-derives them ──

await test('each movement basis reads its own stored totals verbatim', () => {
  // Exclude suspected round trips (the default): received, sent and net come from
  // the churn-excluded fields.
  const excluded = summaryOf();
  assert.equal(excluded.basis.id, 'churn-free');
  assert.equal(figureById(excluded, 'receivedUsd').value, TOTALS.receivedUsd);
  assert.equal(figureById(excluded, 'netOutUsd').value, TOTALS.netOutUsd);
  assert.equal(figureById(excluded, 'netDrainedUsd').value, TOTALS.netDrainedUsd);

  // All observed movements: the churn-inclusive fields.
  const observed = buildFinancialSummary({ totals: TOTALS, bridge: BRIDGE, coverage: COVERAGE, basis: 'all' });
  assert.equal(observed.basis.id, 'all');
  assert.equal(figureById(observed, 'movedInUsd').value, TOTALS.movedInUsd);
  assert.equal(figureById(observed, 'movedOutUsd').value, TOTALS.movedOutUsd);
  assert.equal(figureById(observed, 'netMovedUsd').value, TOTALS.netMovedUsd);

  // Classified outbound keeps its own definition in both modes.
  assert.equal(figureById(excluded, 'exitedUsd').value, TOTALS.exitedUsd);
  assert.equal(figureById(observed, 'exitedUsd').value, TOTALS.exitedUsd);
  assert.equal(figureById(observed, 'exitedUsd').churn, figureById(excluded, 'exitedUsd').churn);

  // No basis prints a figure read from the other one.
  assert.equal(figureById(observed, 'receivedUsd'), undefined);
  assert.equal(figureById(excluded, 'movedOutUsd'), undefined);
});

await test('a stored net that does not equal sent minus received is still printed as stored', () => {
  // Churn inclusion means the stored net is the engine's own figure. A component
  // that subtracted the two primaries would print 899,240,000 here; the stored
  // value is deliberately different, and it is the one that must appear.
  const stored = { ...TOTALS, netMovedUsd: 123_456, netDrainedUsd: 654_321 };
  const observed = buildFinancialSummary({ totals: stored, bridge: BRIDGE, coverage: COVERAGE, basis: 'all' });
  assert.equal(figureById(observed, 'netMovedUsd').value, 123_456);
  const excluded = buildFinancialSummary({ totals: stored, bridge: BRIDGE, coverage: COVERAGE });
  assert.equal(figureById(excluded, 'netDrainedUsd').value, 654_321);
  assert.equal(figureById(observed, 'grossUsd').value, stored.grossUsd, 'no other figure moves with it');
  assert.equal(figureById(excluded, 'grossUsd').value, stored.grossUsd, 'on either basis');
});

await test('a negative net reads as an inflow and keeps its signed value', () => {
  const observed = buildFinancialSummary({
    totals: { ...TOTALS, netMovedUsd: -250 }, bridge: BRIDGE, coverage: COVERAGE, basis: 'all',
  });
  const net = figureById(observed, 'netMovedUsd');
  assert.equal(net.label, 'Net inflow');
  assert.equal(net.display, '$250.00');
  assert.match(net.exact, /signed/);
  assert.equal(figureById(observed, 'movedOutUsd').value, TOTALS.movedOutUsd, 'the movement totals are unchanged');
  assert.equal(figureById(summaryOf(), 'netDrainedUsd').label, 'Net outflow');
});

// ── 03: every figure states its population and basis ──────

await test('each figure carries a definition, basis, included and excluded population', () => {
  const summary = summaryOf();
  for (const fig of [...summary.primary, ...summary.groups.flatMap(group => group.figures)]) {
    assert.ok(fig.definition.length > 0, `${fig.id} states a definition`);
    assert.ok(fig.basis.length > 0, `${fig.id} states its pricing basis`);
    assert.ok(fig.evidence, `${fig.id} offers an evidence shortcut`);
    assert.ok(['priced', 'bridges', 'transactions'].includes(fig.evidence), `${fig.id} points at a real section`);
  }
  assert.ok(figureById(summary, 'exitedUsd').includes.length > 0);
  assert.ok(figureById(summary, 'exitedUsd').excludes.length > 0);
});

await test('churn treatment is stated on the figures it applies to', () => {
  const summary = summaryOf();
  assert.match(figureById(summary, 'grossUsd').churn, /included/);
  assert.match(figureById(summary, 'exitedUsd').churn, /excluded/);
});

await test('coverage always carries its denominator and is never rounded up', () => {
  const summary = summaryOf();
  const coverage = figureById(summary, 'coverage');
  assert.equal(coverage.display, '80%');
  assert.match(coverage.exact, /8 of 10/);
  assert.equal(coverage.coverage, '8 of 10');
  // No pricing run: the coverage is unknown, never 100%.
  const unknown = figureById(summaryOf(TOTALS, BRIDGE, null), 'coverage');
  assert.equal(unknown.display, '—');
  assert.notEqual(unknown.display, '100%');
});

// ── 04: bridge evidence, kept apart ───────────────────────

await test('bridge figures come from the reconciliation', () => {
  const summary = summaryOf();
  assert.equal(figureById(summary, 'bridgeRefundedUsd').value, BRIDGE.verifiedRefundUsd);
  assert.equal(figureById(summary, 'bridgeNetOutstandingUsd').value, BRIDGE.netOutstandingUsd);
  assert.equal(figureById(summary, 'bridgeSettledUsd').value, BRIDGE.settledUsd);
  assert.equal(figureById(summary, 'bridgeUnresolvedUsd').value, BRIDGE.unresolvedUsd);
  assert.equal(figureById(summary, 'bridgePossibleRefundUsd').value, BRIDGE.possibleRefundUsd);
});

await test('a possible refund is disclosed and never deducted from outstanding', () => {
  const summary = summaryOf();
  const possible = figureById(summary, 'bridgePossibleRefundUsd');
  assert.equal(possible.reducesOutstanding, false);
  // Confirmed outstanding is the reconciliation's own figure, not outstanding
  // minus the possible refund: the conditional figure is a different statement.
  assert.equal(figureById(summary, 'bridgeNetOutstandingUsd').value, BRIDGE.netOutstandingUsd);
  assert.notEqual(figureById(summary, 'bridgeNetOutstandingUsd').value, BRIDGE.netOutstandingAssumingPossibleUsd);
  assert.ok(![...summary.primary, ...summary.groups.flatMap(group => group.figures)].some(fig => near(fig.value, BRIDGE.netOutstandingAssumingPossibleUsd, 0.001)),
    'the conditional outstanding is not printed as an outstanding figure');
});

await test('a corroborated refund is counted as possible and said so', () => {
  const summary = summaryOf(TOTALS, { ...BRIDGE, corroboratedRefundUsd: 1_000, possibleRefundUsd: 500 });
  const possible = figureById(summary, 'bridgePossibleRefundUsd');
  assert.equal(possible.value, 1_500);
  assert.match(possible.note, /corroborated/i);
  assert.match(possible.note, /does not reduce/i);
});

// ── 05: language and empty states ─────────────────────────

await test('no figure is labelled as stolen, profit or a loss', () => {
  const summary = summaryOf();
  const banned = /stolen|profit|economic loss|actually exited|successfully bridged|confirmed stolen|drained/i;
  for (const fig of [...summary.primary, ...summary.groups.flatMap(group => group.figures)]) {
    assert.doesNotMatch(fig.label, banned, `${fig.id} is described by what was observed`);
  }
  // The qualification itself is stated, rather than left to the reader.
  assert.match(summary.note, /not additive/i);
  assert.match(summary.note, /not a loss, a profit or an amount proven stolen/i);
});

await test('an unpriced investigation produces no summary at all', () => {
  assert.equal(buildFinancialSummary({ totals: null }), null);
  assert.equal(buildFinancialSummary({}), null);
});

const BRIDGE_ZERO = { verifiedRefundUsd: 0, possibleRefundUsd: 0, corroboratedRefundUsd: 0, netOutstandingUsd: 0, settledUsd: 0, unresolvedUsd: 0 };

await test('a priced investigation with nothing moved prints zeros, not dashes', () => {
  const zeros = Object.fromEntries(Object.keys(TOTALS).map(key => [key, 0]));
  for (const basis of ['churn-free', 'all']) {
    const summary = buildFinancialSummary({ totals: zeros, bridge: BRIDGE_ZERO, coverage: COVERAGE, basis });
    for (const fig of summary.primary) {
      assert.equal(fig.display, '$0.00', `${basis}: ${fig.id} reads as a known zero`);
      assert.equal(fig.known, true);
    }
    assert.equal(summary.primary[2].label, 'Balanced');
  }
});

await test('an unavailable movement is a dash, not a zero, on both bases', () => {
  const sparse = { exitedUsd: 10 };
  const observed = buildFinancialSummary({ totals: sparse, bridge: BRIDGE, coverage: COVERAGE, basis: 'all' });
  for (const id of ['movedInUsd', 'movedOutUsd', 'netMovedUsd']) {
    const fig = figureById(observed, id);
    assert.equal(fig.display, '—', `${id} is unknown, not zero`);
    assert.equal(fig.known, false);
  }
  assert.equal(figureById(observed, 'exitedUsd').display, '$10.00');
  const excluded = buildFinancialSummary({ totals: sparse, bridge: BRIDGE, coverage: COVERAGE });
  for (const id of ['receivedUsd', 'netOutUsd', 'netDrainedUsd']) {
    assert.equal(figureById(excluded, id).display, '—', `${id} is unknown, not zero`);
  }
});

// ── 06: the HYLO benchmark, through the production reconciliation ──

const fixture = name => JSON.parse(fs.readFileSync(path.join('src', 'tests', 'fixtures', name), 'utf8'));
const trace = fixture('hylo-trace.json');
const priced = fixture('hylo-priced.json');
const wallet = trace.investigation.wallet;
const rows = priced.map(row => ({ ...row, direction: row.direction ?? m.directionOf(row, wallet) }));
const hops = m.bridgeHops({ root: wallet, rows: trace.rows, pages: trace.pages, remaining: 0 });
const reconciled = m.reconcileBridges({ hops, rows, wallet });

await test('the HYLO benchmark is unchanged by the redesign', () => {
  const metrics = reconciled.metrics;
  assert.equal(metrics.uniqueRequests, 38);
  assert.equal(metrics.pendingRequests, 37);
  assert.equal(metrics.unresolvedRequests, 1);
  assert.equal(metrics.verifiedSettlements, 0);
  assert.equal(metrics.verifiedRefunds, 0);
  assert.ok(near(metrics.verifiedRefundUsd, 0, 1e-9));
  assert.equal(metrics.possibleRefunds, 1);
  assert.ok(near(metrics.possibleRefundUsd, 85_531.95));
  assert.ok(near(metrics.initiatedUsd, 6_153_492.94));
  assert.ok(near(metrics.netOutstandingUsd, 6_090_354.18));
  assert.ok(near(metrics.netOutstandingAssumingPossibleUsd, 6_004_822.24));
  assert.ok(near(metrics.unresolvedUsd, 63_138.75));
  const pyusd = metrics.byAsset.find(entry => entry.assetKey !== 'SOL');
  assert.ok(pyusd, 'the PYUSD deposit asset is reported separately');
  assert.equal(pyusd.netAssumingPossible, 0.000032);
  console.log(`\nHYLO · ${metrics.uniqueRequests} requests · initiated ${metrics.initiatedUsd.toFixed(2)} · confirmed outstanding ${metrics.netOutstandingUsd.toFixed(2)} · possible ${metrics.possibleRefundUsd.toFixed(2)} · conditional ${metrics.netOutstandingAssumingPossibleUsd.toFixed(2)} · unresolved ${metrics.unresolvedUsd.toFixed(2)}`);
});

await test('an empty reconciliation summarises without inventing a figure', () => {
  const empty = m.reconcileBridges({ hops: [], rows: [], wallet });
  assert.equal(empty.requests.length, 0);
  const totals = { ...Object.fromEntries(Object.keys(TOTALS).map(key => [key, 0])), bridgeMetrics: empty.metrics };
  const summary = buildFinancialSummary({ totals, bridge: empty.metrics, coverage: null });
  assert.equal(figureById(summary, 'bridgeNetOutstandingUsd').value, 0);
  assert.equal(figureById(summary, 'coverage').display, '—');
});

// ── 07: structure preserved (code-level, not rendered) ────

await test('the Money Flow card keeps every control it had', () => {
  const card = read('src/components/trace/ValueMovedCard.jsx');
  // The round-trip control moved into the map's own toolbar, so the card no
  // longer carries a second one; every other control is still here.
  for (const kept of ['Price transfers', 'Re-price', 'Export CSV', 'Keep current pricing', '<MoneyFlowModule', 'onSection']) {
    assert.ok(card.includes(kept), `${kept} is still rendered`);
  }
  // The dashboard module now owns the unpriced state and the four sections, so
  // the card must hand it the pricing action and its running state instead.
  assert.match(card, /onPrice=\{run\}/, 'the dashboard can start pricing from its own header');
  assert.match(card, /running=\{running\}/, 'the pricing state reaches the dashboard');
});

await test('the workspace arranges four sections and a dominant flow', () => {
  const shell = read('src/components/trace/financial/FinancialWorkspace.jsx');
  for (const slot of ['fw-summary', 'fw-flow', 'fw-intel', 'fw-evidence']) {
    assert.ok(shell.includes(slot), `${slot} is a section`);
  }
  const css = read('src/components/trace/financial/financial-workspace.css');
  assert.match(css, /\.fw-flow\s*\{[^}]*min-height/, 'the flow is given a dominant height');
  assert.match(css, /min-width:\s*0/, 'sections may shrink instead of overflowing');
  assert.match(css, /@media \(max-width: 900px\)/, 'the summary reflows on a narrow viewport');
  assert.match(css, /@media \(max-width: 640px\)/, 'the mobile layout is defined');
  assert.match(css, /prefers-reduced-motion/, 'reduced motion is respected');
});

await test('a figure is reachable by keyboard and announces its exact value', () => {
  const summary = read('src/components/trace/financial/FinancialSummary.jsx');
  assert.match(summary, /<button type="button" className="fw-fig"/, 'a figure is a button, not a hover-only element');
  assert.match(summary, /aria-expanded=\{open\}/);
  assert.match(summary, /Exact \$\{fig\.exact\}/, 'the exact reading is announced on focus');
  assert.match(summary, /role="region"/, 'the expanded detail is a labelled region');
});