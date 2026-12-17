// Executable checks for Phase 2.5B.1: grouped wallet selection, unique evidence
// rows, one coordinate system for layout and pointer input, bounded cluster
// rendering at scale, and interactions that never touch the network.
// Run with: node src/tests/phase25b1.test.mjs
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
  stdin: { contents: `export * from '@/lib/network-graph'; export * from '@/lib/network-layout';`, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  buildNetworkGraph, aggregateNodes, sizedNodes, evidenceRows,
  layoutNetwork, fitCamera, pointInView, pickNode, centerOn,
} = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const STAGE = 'src/components/trace/network/NetworkStage.jsx';
const CANVAS = 'src/components/trace/network/NetworkCanvas.jsx';
const LIST = 'src/components/trace/network/NetworkEvidenceList.jsx';
const LAYOUT = 'src/lib/network-layout.js';
const GRAPH = 'src/lib/network-graph.js';

const flow = (sig, direction) => ({
  a: direction === 'in' ? 'PEER' : 'ROOT',
  b: direction === 'in' ? 'ROOT' : 'PEER',
  token: 'USDC', units: '1000000', decimals: 6, legIndex: 0,
  t: { sig, time: 1700000000 },
});
const peer = (ins, outs) => ({ in: ins, out: outs, signatures: new Set() });
const peers = count => new Map(Array.from({ length: count }, (_, i) => [
  `Wallet${String(i).padStart(4, '0')}${'x'.repeat(30)}`,
  peer([flow(`in-${i}`, 'in')], i % 4 === 0 ? [flow(`out-${i}`, 'out')] : []),
]));

const view150 = aggregateNodes(sizedNodes(buildNetworkGraph({ root: 'ROOT', peers: peers(150) }).nodes));
const view150Mobile = aggregateNodes(sizedNodes(buildNetworkGraph({ root: 'ROOT', peers: peers(150) }).nodes), { limit: 48 });

// --- 1. grouped wallet selection -------------------------------------------
await test('1. a grouped wallet is promoted into the graph, so focus has a position', () => {
  const target = view150.clusters[0].nodes[0];
  assert.equal(view150.shown.some(node => node.id === target.id), false, 'it starts grouped');
  const plain = layoutNetwork({ nodes: view150.shown, clusters: view150.clusters, width: 1200, height: 800 });
  assert.equal(plain.positions.has(target.id), false, 'a grouped wallet has no position of its own');
  const promoted = layoutNetwork({ nodes: view150.shown, clusters: view150.clusters, pinned: [{ ...target, promoted: true }], width: 1200, height: 800 });
  assert.ok(promoted.positions.has(target.id), 'the selected grouped wallet is given a position');
  const stage = read(STAGE);
  assert.match(stage, /setPromotedId\(view\.shown\.some\(item => item\.id === next\) \? null : next\)/);
  assert.match(stage, /pinned/);
});

await test('2. promoting a wallet never moves the nodes already on screen', () => {
  const target = view150.clusters[1].nodes[2];
  const plain = layoutNetwork({ nodes: view150.shown, clusters: view150.clusters, width: 1200, height: 800 });
  const promoted = layoutNetwork({ nodes: view150.shown, clusters: view150.clusters, pinned: [{ ...target, promoted: true }], width: 1200, height: 800 });
  for (const node of view150.shown) {
    assert.deepEqual(promoted.positions.get(node.id), plain.positions.get(node.id), `${node.id} stays where it was`);
  }
  for (const cluster of view150.clusters) {
    assert.deepEqual(promoted.positions.get(cluster.id), plain.positions.get(cluster.id), `${cluster.id} stays where it was`);
  }
  assert.match(read(LAYOUT), /items\.push\(\.\.\.pinned/, 'promoted wallets are placed after the rest');
});

await test('3. the camera centres the selected wallet and moves smoothly', () => {
  const target = view150.clusters[0].nodes[0];
  const layout = layoutNetwork({ nodes: view150.shown, clusters: view150.clusters, pinned: [target], width: 900, height: 620 });
  const point = layout.positions.get(target.id);
  const pan = centerOn(point, 900, 620);
  const at = pointInView(point, { x: pan.x, y: pan.y, zoom: 1.35 }, 900, 620);
  assert.ok(Math.abs(at.x - 450) < 1e-9 && Math.abs(at.y - 310) < 1e-9, 'the wallet lands at the centre');
  const stage = read(STAGE);
  assert.match(stage, /requestAnimationFrame\(step\)/, 'the camera is animated');
  assert.match(stage, /prefers-reduced-motion/, 'and lands immediately under reduced motion');
  assert.match(stage, /setFocusRequest\(next\)/);
});

await test('4. a selected wallet keeps its directional relationships highlighted', () => {
  const canvas = read(CANVAS);
  assert.match(canvas, /const dim = selected && selected !== node\.id/);
  assert.match(read(STAGE), /nodes: drawn/);
  assert.match(read(STAGE), /const drawn = useMemo\(\(\) => \(pinned\.length \? \[\.\.\.view\.shown, \.\.\.pinned\] : view\.shown\)/);
});

await test('5. selecting a cluster exposes its members instead of a wallet', () => {
  const cluster = view150.clusters[0];
  assert.ok(cluster.members.length > 0);
  const stage = read(STAGE);
  assert.match(stage, /if \(cluster\) \{ setOpenCluster\(cluster\.id\); return; \}/, 'a cluster is not treated as a wallet');
  const list = read(LIST);
  assert.match(list, /cluster\.nodes\.map/, 'the members are listed');
  assert.match(stage, /onCluster=\{setOpenCluster\}/);
  assert.match(list, /selectedRow\?\.clusterId/, 'a selected member opens its group');
  assert.match(read(CANVAS), /selected === cluster\.id/, 'the cluster itself is marked as selected');
});

await test('6. a way back to the complete network exists', () => {
  const stage = read(STAGE);
  assert.match(stage, /const home = \(\) => \{[\s\S]*?setPromotedId\(null\);[\s\S]*?animateTo\(\{ x: 0, y: 0 \}, 1\)/);
  assert.match(stage, /Fit network/);
  assert.match(stage, /Clear selection/);
});

// --- 2. one evidence entry per wallet --------------------------------------
await test('7. 150 discovered wallets yield 150 unique evidence entries on desktop', () => {
  assert.equal(view150.shown.length, 120);
  assert.equal(view150.counts.aggregated, 30);
  const rows = evidenceRows(view150);
  assert.equal(rows.length, 150, 'every counterparty appears exactly once');
  assert.equal(new Set(rows.map(row => row.node.id)).size, 150);
  assert.equal(rows.filter(row => row.clusterId).length, 30);
});

await test('8. 150 discovered wallets yield 150 unique evidence entries on mobile', () => {
  assert.equal(view150Mobile.shown.length, 48);
  assert.equal(view150Mobile.counts.aggregated, 102);
  const rows = evidenceRows(view150Mobile);
  assert.equal(rows.length, 150);
  assert.equal(new Set(rows.map(row => row.node.id)).size, 150);
  assert.equal(rows.filter(row => row.clusterId).length, 102);
});

await test('9. a promoted wallet is still one entry, never two', () => {
  const target = view150.clusters[0].nodes[0];
  const withPromotion = evidenceRows({ shown: [...view150.shown, { ...target, promoted: true }], clusters: view150.clusters });
  assert.equal(withPromotion.length, 150, 'the promoted wallet is de-duplicated');
  assert.equal(withPromotion.filter(row => row.node.id === target.id).length, 1);
  const list = read(LIST);
  assert.match(list, /evidenceRows\(\{ shown, clusters \}\)/);
  assert.match(list, /All retrieved relationships \(\{completeRows\.length\}\)/);
  assert.doesNotMatch(list, /\{nodes\.map/, 'the double iteration is gone');
});

await test('10. the full address and a copy action are always available', () => {
  const list = read(LIST);
  assert.match(list, /<code className="ns-entry-address">\{node\.address\}<\/code>/, 'the whole address is printed');
  assert.match(list, /node\.label \?\? 'Unlabelled wallet'/, 'a label is shown when there is one');
  assert.match(list, /navigator\.clipboard\?\.writeText\(address\)/);
  assert.match(list, /aria-label=\{`Copy address \$\{node\.address\}`\}/);
  assert.match(read('src/components/trace/network/network.css'), /\.ns-entry-address \{[^}]*overflow-wrap: anywhere/);
});

await test('11. grouped membership stays navigable', () => {
  const list = read(LIST);
  assert.match(list, /cluster\.members\.length\} grouped wallets/);
  assert.match(list, /aria-expanded=\{isOpen\(cluster\)\}/);
  assert.match(list, /const isOpen = cluster => expanded\.has\(cluster\.id\) \|\| openCluster === cluster\.id/);
});

// --- 3. one coordinate system ---------------------------------------------
await test('12. layout, camera and pointer input share the canvas frame', () => {
  const stage = read(STAGE);
  assert.match(stage, /const frame = useRef\(null\)/, 'the canvas frame is measured');
  assert.match(stage, /observer\.observe\(element\)/);
  assert.match(stage, /className="ns-canvas-wrap" ref=\{frame\}/, 'the footer is outside the measured frame');
  assert.match(stage, /pickNode\(layout\.positions, camera, size\.width \|\| 900, size\.height \|\| 600, x, y\)/);
  assert.match(stage, /width: size\.width \|\| 900,\n\s+height: size\.height \|\| 600,/);
  assert.doesNotMatch(stage, /const wrap = useRef/, 'the outer stage is no longer measured');
});

await test('13. a click lands on the wallet under the pointer after a resize', () => {
  const nodes = sizedNodes(buildNetworkGraph({ root: 'ROOT', peers: peers(40) }).nodes.slice(0, 30));
  const small = layoutNetwork({ nodes, clusters: [], width: 520, height: 380 });
  const camera = { x: 0, y: 0, zoom: fitCamera(small, { width: 520, height: 380 }).zoom };
  const target = nodes[3];
  const at = pointInView(small.positions.get(target.id), camera, 520, 380);
  assert.equal(pickNode(small.positions, camera, 520, 380, at.x + 2, at.y - 2).id, target.id);
  assert.equal((pickNode(small.positions, camera, 520, 380, at.x + 400, at.y) ?? {}).id ?? null, null, 'empty space picks nothing');
});

await test('14. pan, zoom and fullscreen sizes keep the pointer mapping exact', () => {
  const nodes = sizedNodes(buildNetworkGraph({ root: 'ROOT', peers: peers(40) }).nodes.slice(0, 30));
  const layout = layoutNetwork({ nodes, clusters: [], width: 900, height: 620 });
  for (const frame of [{ width: 900, height: 620 }, { width: 1920, height: 1080 }, { width: 390, height: 500 }]) {
    const camera = { x: 42, y: -18, zoom: 1.6 };
    const target = nodes[7];
    const at = pointInView(layout.positions.get(target.id), camera, frame.width, frame.height);
    assert.equal(pickNode(layout.positions, camera, frame.width, frame.height, at.x, at.y).id, target.id, `${frame.width}x${frame.height}`);
  }
  assert.equal(pickNode(layout.positions, { x: 0, y: 0, zoom: 1 }, 900, 620, 450, 310), null, 'the subject is not a selectable counterparty');
});

await test('15. touch and drag use the same coordinates as the drawing', () => {
  const canvas = read(CANVAS);
  assert.match(canvas, /const rect = canvas\.getBoundingClientRect\(\)/);
  assert.match(canvas, /event\.clientX - rect\.left, event\.clientY - rect\.top/);
  assert.match(canvas, /pointerdown/);
  assert.match(canvas, /pointerup/);
  assert.match(canvas, /const w = canvas\.clientWidth/);
});

// --- 4. scale --------------------------------------------------------------
await test('16. cluster rendering stays bounded from 1 to 5,000 counterparties', () => {
  for (const count of [1, 10, 150, 500, 1000, 5000]) {
    const graph = buildNetworkGraph({ root: 'ROOT', peers: peers(count) });
    const sized = sizedNodes(graph.nodes);
    const view = aggregateNodes(sized, { limit: 120 });
    assert.ok(view.clusters.length <= 24, `${count}: ${view.clusters.length} clusters stay legible`);
    assert.equal(view.shown.length + view.counts.aggregated, count, `${count}: nothing dropped`);
    const rows = evidenceRows(view);
    assert.equal(rows.length, count, `${count}: every address is reachable`);
    assert.equal(new Set(rows.map(row => row.node.id)).size, count);
    const started = Date.now();
    const layout = layoutNetwork({ nodes: view.shown, clusters: view.clusters, width: 1440, height: 900 });
    assert.ok(Date.now() - started < 1500, `${count}: layout stays responsive`);
    assert.equal(layout.positions.size, view.shown.length + view.clusters.length + 1);
    const fit = fitCamera(layout, { width: 1440, height: 900 });
    assert.ok(fit.zoom > 0 && fit.zoom <= 2.2, `${count}: the camera fits the frame`);
  }
});

await test('17. a large investigation keeps every relationship in its cluster', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: peers(5000) });
  const sized = sizedNodes(graph.nodes);
  const view = aggregateNodes(sized, { limit: 120 });
  assert.equal(view.clusters.length, 24);
  const grouped = view.clusters.flatMap(cluster => cluster.members);
  assert.equal(grouped.length, 4880);
  assert.equal(new Set(grouped).size, 4880);
  const shownIds = new Set(view.shown.map(node => node.id));
  const groupedCount = sized.filter(node => !shownIds.has(node.id)).reduce((sum, node) => sum + node.count, 0);
  assert.equal(view.clusters.reduce((sum, cluster) => sum + cluster.count, 0), groupedCount, 'no transfer is lost to grouping');
});

await test('18. the evidence list renders in bounded pages', () => {
  const list = read(LIST);
  assert.match(list, /const PAGE = 200/);
  assert.match(list, /rows\.slice\(0, limit\)\.map/);
  assert.match(list, /setLimit\(value => value \+ PAGE\)/);
});

// --- 5. interactions never touch the network ------------------------------
await test('19. replay, selection, camera and cluster expansion make no request', () => {
  for (const file of [STAGE, CANVAS, LIST, 'src/lib/network-graph.js', LAYOUT, 'src/components/trace/network/NetworkTraceGuide.jsx']) {
    assert.doesNotMatch(read(file), /fetch\(|base44|useQuery|useServerFn|invoke\(/, `${file} stays local`);
  }
  const stage = read(STAGE);
  assert.match(stage, /setReplay\(value => value \+ 1\)/);
  assert.doesNotMatch(stage, /createInvestigation|startInvestigation|priceInvestigation/, 'no investigation or pricing call');
});

await test('20. a selection survives new pages arriving', () => {
  const stage = read(STAGE);
  assert.match(stage, /const \[own, setOwn\] = useState\(null\)/);
  assert.doesNotMatch(stage, /useEffect\(\(\) => \{ setOwn\(null\)/, 'nothing resets it when the graph changes');
  const target = view150.clusters[0].nodes[0].id;
  const grown = aggregateNodes(sizedNodes(buildNetworkGraph({ root: 'ROOT', peers: peers(220) }).nodes));
  const stillThere = grown.shown.some(node => node.id === target) || grown.clusters.some(cluster => cluster.members.includes(target));
  assert.equal(stillThere, true, 'the selected wallet is still in the graph to stay selected');
  assert.equal(stage.includes('promotedId'), true);
});

await test('21. reduced motion still delivers the whole network', () => {
  const stage = read(STAGE);
  assert.match(stage, /prefers-reduced-motion/);
  assert.match(stage, /if \(reduce\) \{ setPan\(target\); setZoom\(targetZoom\); return; \}/);
  assert.match(read(CANVAS), /prefers-reduced-motion/);
  const layout = layoutNetwork({ nodes: view150.shown, clusters: view150.clusters, width: 900, height: 620 });
  assert.ok(layout.positions.size > 1, 'the network is placed without any animation');
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);