// Executable checks for Phase 2.5C: the environment's intelligence panel reads the
// same reconciled historical valuation as the rest of the workspace, the network
// uses the whole circle for a small investigation, and one wallet's relationship
// reads the same in every surface.
// Run with: node src/tests/phase25c.test.mjs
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

const bundled = await build({
  stdin: {
    contents: `export * from '@/lib/network-graph';
export * from '@/lib/network-layout';
export * from '@/lib/presentation-lifecycle';
export * from '@/lib/counterparty-scope';
export * from '@/lib/overview-model';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  buildNetworkGraph, directionText, DIRECTION_LABEL,
  layoutNetwork, fitCamera, pointInView,
  revealProgress, sceneFor, PRESENTATION, PRESENTATION_END,
  summarizeCounterparties, historicalScope, directionOf,
  counterpartyRanking, DIRECTION_LABELS,
} = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const STAGE = 'src/components/trace/network/NetworkStage.jsx';
const CANVAS = 'src/components/trace/network/NetworkCanvas.jsx';
const PANEL = 'src/components/trace/ActiveInvestigation.jsx';
const LAYOUT = 'src/lib/network-layout.js';
const RUN = 'src/components/trace/TraceRun.jsx';

const flow = (sig, direction, extra = {}) => ({
  a: direction === 'in' ? 'PEER' : 'ROOT',
  b: direction === 'in' ? 'ROOT' : 'PEER',
  token: 'USDC', units: '1000000', decimals: 6, legIndex: 0,
  t: { sig, time: 1700000000 }, ...extra,
});
const peer = (ins, outs) => ({ in: ins, out: outs, signatures: new Set() });
const peers = count => new Map(Array.from({ length: count }, (_, i) => [
  `Wallet${String(i).padStart(2, '0')}${'x'.repeat(32)}`,
  peer([flow(`in-${i}`, 'in')], i % 2 === 0 ? [flow(`out-${i}`, 'out')] : []),
]));

// --- 1. the eight-wallet investigation uses the whole circle ----------------
const eight = buildNetworkGraph({ root: 'ROOT', peers: peers(8) });
const eightLayout = layoutNetwork({ nodes: eight.nodes, clusters: [], width: 1440, height: 900 });
const quadrantOf = (point, center) => `${point.y < center.y ? 'top' : 'bottom'}-${point.x < center.x ? 'left' : 'right'}`;

await test('1. eight counterparties occupy all four quadrants', () => {
  const counts = new Map([['top-left', 0], ['top-right', 0], ['bottom-left', 0], ['bottom-right', 0]]);
  for (const node of eight.nodes) {
    const point = eightLayout.positions.get(node.id);
    assert.ok(point, `${node.id} has a position`);
    const key = quadrantOf(point, eightLayout.center);
    counts.set(key, counts.get(key) + 1);
  }
  for (const [quadrant, count] of counts) assert.ok(count > 0, `${quadrant} holds at least one wallet (${count})`);
  const values = [...counts.values()];
  assert.ok(Math.max(...values) - Math.min(...values) <= 1, `the quadrants are balanced: ${values.join('/')}`);
});

await test('2. the circle is evenly divided, not filled from the top', () => {
  for (const count of [3, 5, 6, 7, 8, 9, 12]) {
    const graph = buildNetworkGraph({ root: 'ROOT', peers: peers(count) });
    const layout = layoutNetwork({ nodes: graph.nodes, clusters: [], width: 1200, height: 800 });
    // The ring is an ellipse because the frame is wider than it is tall, so the
    // spacing is measured in the ring's own geometry: a wide frame must not
    // concentrate the wallets on one side of the circle.
    const angles = graph.nodes.map(node => {
      const point = layout.positions.get(node.id);
      return Math.atan2((point.y - layout.center.y) / layout.squash, point.x - layout.center.x);
    }).sort((a, b) => a - b);
    const gaps = angles.map((angle, index) => {
      const next = index === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[index + 1];
      return next - angle;
    });
    const spread = Math.max(...gaps) - Math.min(...gaps);
    assert.ok(spread < 0.08, `${count} wallets: even angular spacing (spread ${spread.toFixed(3)} rad)`);
    // A single arc would leave one side of the circle empty; the widest gap stays
    // close to one step instead of half the circle.
    assert.ok(Math.max(...gaps) < (Math.PI * 2) / count + 0.08, `${count} wallets: no empty hemisphere`);
    // Every quadrant is represented, at every size.
    const quadrants = new Set(graph.nodes.map(node => quadrantOf(layout.positions.get(node.id), layout.center)));
    assert.equal(quadrants.size, Math.min(4, count), `${count} wallets: all reachable quadrants used`);
  }
});

await test('3. nothing is clipped by the frame the camera fits', () => {
  for (const [width, height] of [[1440, 900], [1024, 720], [820, 620], [390, 700]]) {
    const graph = buildNetworkGraph({ root: 'ROOT', peers: peers(8) });
    const layout = layoutNetwork({ nodes: graph.nodes, clusters: [], width, height });
    const camera = fitCamera(layout, { width, height, insets: { top: 46, right: 10, bottom: 66, left: 10 } });
    for (const node of graph.nodes) {
      const at = pointInView(layout.positions.get(node.id), camera, width, height);
      assert.ok(at.x >= 0 && at.x <= width, `${width}x${height}: ${node.id} inside the frame horizontally (${at.x.toFixed(1)})`);
      assert.ok(at.y >= 0 && at.y <= height, `${width}x${height}: ${node.id} inside the frame vertically (${at.y.toFixed(1)})`);
    }
  }
});

await test('4. no two wallets overlap on the canvas', () => {
  const nodes = [...eight.nodes];
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = eightLayout.positions.get(nodes[i].id);
      const b = eightLayout.positions.get(nodes[j].id);
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(gap >= a.r + b.r, `${nodes[i].id} and ${nodes[j].id} keep their own space (${gap.toFixed(1)} >= ${(a.r + b.r).toFixed(1)})`);
    }
  }
});

// --- 2. one relationship, one answer ---------------------------------------
// The shape of the reported discrepancy: a wallet that both sends and receives.
const bothWays = new Map([
  ['HHUvrsample1111111111111111111111111111111111', peer([flow('h-in', 'in')], [flow('h-out', 'out')])],
  ['Other222222222222222222222222222222222222222', peer([flow('o-in', 'in')], [])],
]);

await test('5. a wallet that both sends and receives reads bidirectional everywhere', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: bothWays });
  const node = graph.nodes.find(item => item.address.startsWith('HHUvr'));
  assert.equal(node.direction, 'both');
  assert.equal(node.inCount, 1);
  assert.equal(node.outCount, 1);
  assert.equal(directionText('both'), DIRECTION_LABEL.both);

  // The same wallet through the ranking the Overview prints.
  const entries = [
    { counterparty: node.address, inbound: true, time: 1700000000, token: 'USDC', usd: 10 },
    { counterparty: node.address, inbound: false, time: 1700000060, token: 'USDC', usd: 10 },
  ];
  const ranking = counterpartyRanking({ entries });
  const row = ranking.rows.find(item => item.address === node.address);
  assert.equal(row.direction, 'both', 'the ranking names the same relationship');
  assert.equal(row.inCount, node.inCount);
  assert.equal(row.outCount, node.outCount);
  assert.equal(DIRECTION_LABELS[row.direction], directionText(node.direction), 'both surfaces print the same words');
});

await test('6. the panel describes the relationship from the evidence it shows', () => {
  const panel = read(PANEL);
  assert.match(panel, /plural\(chosen\.count, 'transfer', 'transfers'\)/);
  assert.match(panel, /plural\(chosen\.inCount, 'incoming', 'incoming'\)/);
  assert.match(panel, /plural\(chosen\.outCount, 'outgoing', 'outgoing'\)/);
  assert.match(panel, /directionText\(chosen\.direction\)/);
  // No second count is invented: the panel never recomputes a direction itself.
  assert.doesNotMatch(panel, /chosen\.inCount\s*&&\s*chosen\.outCount/);
});

// --- 3. the reconciled valuation, with every 2.5B.4 safeguard --------------
const scope = { basis: 'historical', priced: 6, count: 8, denominator: 900, coverage: 75, unpriced: 2 };

await test('7. counterparty dollars are admitted only with a compatible scope', () => {
  assert.ok(historicalScope(scope, 3), 'a current scope is eligible');
  assert.equal(historicalScope(null, 3), null, 'no scope, no dollars');
  assert.equal(historicalScope({ ...scope, basis: 'estimate' }, 3), null, 'a non-historical basis is refused');
  assert.equal(historicalScope({ ...scope, count: 2 }, 3), null, 'a scope describing fewer legs than addresses is refused');
  assert.equal(historicalScope({ ...scope, priced: -1 }, 3), null, 'an impossible priced count is refused');
});

await test('8. the panel reads the reconciled rows and nothing else', () => {
  const panel = read(PANEL);
  assert.match(panel, /historicalScope\(priced\.counterpartyScope, rows\.length\)/, 'the scope is validated before use');
  assert.match(panel, /if \(!rows\?\.length \|\| priced\?\.stale\) return null;/, 'a stale run contributes nothing');
  assert.match(panel, /pricedLegs > 0/, 'only a priced leg creates a value');
  assert.match(panel, /: null,/, 'an unpriced wallet keeps a null value');
  assert.doesNotMatch(panel, /price_usd|coingecko|InvokeLLM|fetch\(/, 'the environment never prices anything itself');
});

await test('9. an unpriced counterparty is never a zero-dollar counterparty', () => {
  const rows = [
    { investigation_id: 'i', owner_id: 'o', from_address: 'ROOT', to_address: 'Peer', signature: 's1', hop_index: 0, value_usd: null, confidence: 'unpriced', block_time: 1700000000 },
    { investigation_id: 'i', owner_id: 'o', from_address: 'ROOT', to_address: 'Peer', signature: 's2', hop_index: 1, value_usd: 120, confidence: 'exact', block_time: 1700000060 },
  ];
  const summary = summarizeCounterparties(rows, 'ROOT');
  const entry = summary.byAddress.get('Peer');
  assert.equal(entry.pricedOut, 1);
  assert.equal(entry.unpricedOut, 1);
  assert.equal(entry.outUsd, 120);
  // The coverage states its own population, so a partial figure is never read as
  // the whole of what moved.
  assert.equal(summary.scope.coverage, 50);
  assert.equal(summary.scope.count, 2);
});

await test('10. the panel states its valuation basis and coverage', () => {
  const panel = read(PANEL);
  assert.match(panel, /Historical value at the time each transfer moved/, 'the basis is named');
  assert.match(panel, /valuation\.scope\.coverage/, 'the coverage is printed');
  assert.match(panel, /no priced transfer/, 'an unpriced wallet says so instead of printing zero');
  assert.match(panel, /no historical price/, 'the unpriced legs are disclosed');
});

// --- 4. the cinematic hands over ------------------------------------------
await test('11. the sequence reveals every wallet once and then hands over', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: peers(8) });
  const total = graph.nodes.length;
  const discovering = { ...sceneFor(6000), progress: 1 };
  assert.equal(discovering.id, PRESENTATION.DISCOVERING, 'the reveal stage is the discovery stage');
  const reveal = graph.nodes.map((_, index) => revealProgress(discovering, index, total));
  assert.ok(reveal.every(value => value >= 1), 'every wallet is revealed when the stage completes');
  const midway = { ...sceneFor(6000), progress: 0.4 };
  assert.ok(
    revealProgress(midway, 0, total) >= revealProgress(midway, total - 1, total),
    'the reveal order is stable and reaches the last wallet last',
  );
  const end = sceneFor(PRESENTATION_END);
  assert.equal(end.done, true, 'the sequence ends on its own clock');
  assert.equal(end.id, PRESENTATION.INTERACTIVE, 'and hands control over');
  assert.equal(sceneFor(0, { reduced: true }).done, true, 'reduced motion skips straight to the network');
});

await test('12. the hand-over fades and respects reduced motion', () => {
  const cinematic = read('src/components/trace/EnterGrid.jsx');
  assert.match(cinematic, /data-leaving=\{leaving \|\| undefined\}/, 'the overlay is marked while it leaves');
  assert.match(cinematic, /window\.setTimeout\(\(\) => finish\.current\?\.\(\), reduce \? 0 : 460\)/, 'the fade has a bounded life and is skipped for reduced motion');
  assert.match(cinematic, /if \(settled\.current\) return;/, 'the hand-over happens once');
  const css = read('src/components/trace/enter-grid.css');
  assert.match(css, /\.eg-stage \{[\s\S]*?transition: opacity 460ms ease;/, 'the fade is a transition, not a cut');
  assert.match(css, /\.eg-stage\[data-leaving="true"\] \{ opacity: 0; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.eg-stage \{ transition: none; \}/, 'reduced motion cuts straight over');
});

await test('13. the environment keeps the network as the dominant surface', () => {
  const css = read('src/components/trace/active-investigation.css');
  assert.match(css, /grid-template-columns: 78fr 22fr/, 'the network keeps the larger share');
  assert.match(css, /\.ai-panel\[data-open="false"\] \.ai-entity,[\s\S]*?display: none;/, 'a collapsed panel gives the room back');
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/, 'a phone stacks the panel under the network');
  const stage = read(STAGE);
  assert.match(stage, /aria-label="Fit network"/);
  assert.match(stage, /aria-label="Clear selection"/);
});

await test('14. nothing in the environment requests data on its own', () => {
  for (const file of [PANEL, STAGE, CANVAS]) {
    assert.doesNotMatch(read(file), /fetch\(|useServerFn|invoke\(/, `${file} makes no request`);
  }
  const layout = read(LAYOUT);
  assert.match(layout, /items\.push\(\.\.\.pinned/, 'a promoted wallet is placed after the settled network');
  assert.match(layout, /const settledItems = items\.slice\(0, settled\);/, 'the settled ring composition never changes for it');
});

await test('15. the reconciled rows travel with the scope that produced them', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /counterparties: priced\.summary \? \(priced\.counterparties \?\? null\) : null/, 'the rows are published only with a stored pricing run');
  assert.match(report, /counterpartyScope: priced\.summary \? \(priced\.counterpartyScope \?\? null\) : null/, 'and always with their scope');
  assert.match(report, /stale: !!priced\.stale/, 'staleness travels with them');
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);