// Executable checks for Phase 2.5B: the normalized network contract, the corrected
// transfer direction, adaptive rendering instead of a silent cap, and a cinematic
// whose lifecycle is independent of retrieval.
// Run with: node tests/phase25b.test.mjs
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

const entry = `export * from '@/lib/network-graph';
export * from '@/lib/network-layout';
export * from '@/lib/presentation-lifecycle';
export * from '@/lib/grid-lifecycle';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  buildNetworkGraph, aggregateNodes, sizedNodes, sizeOf, peerEntries, directionText,
  layoutNetwork, fitCamera, PRESENTATION, PRESENTATION_END, sceneFor, presentationDone, revealProgress,
  INTRO, introFor,
} = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// A peer map entry exactly as traceFindings builds it: arrays of transfer legs.
const flow = (sig, direction, token = 'USDC') => ({
  a: direction === 'in' ? 'PEER' : 'ROOT',
  b: direction === 'in' ? 'ROOT' : 'PEER',
  token, units: '1000000', decimals: 6, legIndex: 0,
  t: { sig, time: 1700000000 },
});
const peer = (ins, outs) => ({ in: ins, out: outs, signatures: new Set() });
const peersOf = rows => new Map(rows);

const twoWay = peersOf([
  ['PeerIncomingOnly1111111111111111111111111111', peer([flow('s1', 'in'), flow('s2', 'in'), flow('s3', 'in')], [])],
  ['PeerOutgoingOnly2222222222222222222222222222', peer([], [flow('s4', 'out')])],
  ['PeerBothWays333333333333333333333333333333', peer([flow('s5', 'in')], [flow('s5', 'out'), flow('s6', 'out')])],
]);

// --- 1. the data contract ---------------------------------------------------
await test('1. wallet identities come from the peer map keys', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: twoWay });
  assert.deepEqual(graph.nodes.map(node => node.id).sort(), [...twoWay.keys()].sort());
  assert.ok(graph.nodes.every(node => node.address === node.id), 'the key is the address');
  const fromValues = buildNetworkGraph({ root: 'ROOT', peers: [...twoWay.values()] });
  assert.equal(fromValues.nodes.length, 0, 'values without their keys yield no invented identity');
  assert.equal(peerEntries([{ in: [], out: [] }]).length, 0);
  const canvas = read('src/components/trace/network/NetworkCanvas.jsx');
  assert.doesNotMatch(canvas, /String\(index\)|index\)\s*\)/, 'no identity from an array index');
});

await test('2. counts are array lengths and transactions are unique signatures', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: twoWay });
  const incoming = graph.nodes.find(node => node.id.startsWith('PeerIncomingOnly'));
  const both = graph.nodes.find(node => node.id.startsWith('PeerBothWays'));
  assert.equal(incoming.inCount, 3);
  assert.equal(incoming.outCount, 0);
  assert.equal(incoming.count, 5 - 2);
  assert.equal(incoming.txCount, 3);
  assert.equal(both.inCount, 1);
  assert.equal(both.outCount, 2);
  assert.equal(both.count, 3);
  assert.equal(both.txCount, 2, 'the shared signature counts once');
  assert.equal(both.direction, 'both');
  assert.equal(incoming.direction, 'in');
  assert.equal(graph.counts.inbound, 4);
  assert.equal(graph.counts.outbound, 3);
});

await test('3. an inbound leg travels from the counterparty to the subject', () => {
  const canvas = read('src/components/trace/network/NetworkCanvas.jsx');
  assert.match(canvas, /const inbound = node\.direction === 'in' \|\| node\.direction === 'both'/);
  assert.match(canvas, /if \(inbound\) \{[\s\S]*?place\(1 - travel\)/, 'the packet runs toward the subject');
  const cinematic = read('src/components/trace/EnterGrid.jsx');
  assert.match(cinematic, /const step = inbound \? 1 - travel : travel/);
});

await test('4. an outbound leg travels away from the subject', () => {
  const canvas = read('src/components/trace/network/NetworkCanvas.jsx');
  assert.match(canvas, /const outbound = node\.direction === 'out' \|\| node\.direction === 'both'/);
  assert.match(canvas, /if \(outbound\) \{[\s\S]*?place\(travel\)/, 'the packet runs away from the subject');
  assert.match(canvas, /const sign = inbound && !outbound \? -1 : 1/, 'the chevron repeats the direction');
});

await test('5. a bidirectional wallet shows movement both ways', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: twoWay });
  const both = graph.nodes.find(node => node.direction === 'both');
  assert.ok(both, 'the relationship is recognised as bidirectional');
  assert.equal(both.inCount > 0 && both.outCount > 0, true);
  assert.equal(graph.counts.bidirectional, 1);
  assert.equal(directionText('both'), 'Bidirectional');
  const canvas = read('src/components/trace/network/NetworkCanvas.jsx');
  assert.match(canvas, /if \(inbound\) \{/);
  assert.match(canvas, /if \(outbound\) \{/);
});

await test('6. no arithmetic is done on a transfer array', () => {
  const graphSource = read('src/lib/network-graph.js');
  assert.match(graphSource, /inRefs\.length/);
  assert.match(graphSource, /outRefs\.length/);
  for (const file of ['src/components/trace/network/NetworkCanvas.jsx', 'src/components/trace/network/NetworkStage.jsx', 'src/components/trace/ActiveInvestigation.jsx', 'src/components/trace/EnterGrid.jsx']) {
    const source = read(file);
    assert.doesNotMatch(source, /\.in\s*\+\s*[a-zA-Z]*\.?out|peer\.in \+ peer\.out/, `${file} never adds transfer arrays`);
  }
  const active = read('src/components/trace/ActiveInvestigation.jsx');
  assert.match(active, /buildNetworkGraph\(\{ root: view\?\.root, peers: metrics\.peers \}\)/);
  assert.doesNotMatch(active, /\[\.\.\.metrics\.peers\.values\(\)\]/, 'the keyless array is gone');
});

// --- 2. scale ---------------------------------------------------------------
const many = peersOf(Array.from({ length: 200 }, (_, i) => [
  `Wallet${String(i).padStart(3, '0')}${'x'.repeat(30)}`,
  peer([flow(`in-${i}`, 'in')], i % 3 === 0 ? [flow(`out-${i}`, 'out')] : []),
]));

await test('7. more than 64 counterparties are all kept and the excess is disclosed', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: many });
  assert.equal(graph.nodes.length, 200, 'every retrieved counterparty is in the graph');
  const view = aggregateNodes(sizedNodes(graph.nodes), { limit: 120 });
  assert.equal(view.shown.length, 120);
  assert.equal(view.counts.aggregated, 80);
  assert.equal(view.clusters.length, 7);
  const grouped = view.clusters.flatMap(cluster => cluster.members);
  assert.equal(grouped.length, 80, 'every grouped wallet keeps its address');
  assert.equal(new Set(grouped).size, 80);
  assert.equal(new Set([...view.shown.map(node => node.id), ...grouped]).size, 200);
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.doesNotMatch(stage, /slice\(0, 64\)/);
  assert.match(stage, /grouped/);
  assert.match(read('src/components/trace/network/NetworkEvidenceList.jsx'), /cluster\.nodes\.map/);
});

await test('8. an empty investigation shows the subject alone', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: new Map() });
  assert.equal(graph.nodes.length, 0);
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.counts.discovered, 0);
  const layout = layoutNetwork({ nodes: [], clusters: [], width: 900, height: 600 });
  assert.equal(layout.positions.size, 1, 'only the subject is placed');
  assert.ok(layout.positions.has('subject'));
  assert.match(read('src/components/trace/network/NetworkStage.jsx'), /No direct counterparty appears in the pages read/);
});

// --- 3. presentation lifecycle ---------------------------------------------
await test('9. a run that finishes in one second keeps its sequence', () => {
  assert.equal(sceneFor(1000).id, PRESENTATION.CONNECTING);
  assert.equal(presentationDone(1000), false, 'retrieval finishing does not end the sequence');
  assert.equal(presentationDone(PRESENTATION_END), true);
  assert.equal(PRESENTATION_END >= 8000 && PRESENTATION_END <= 12000, true, 'the sequence lasts eight to twelve seconds');
});

await test('10. slow retrieval adds nodes without inventing any', () => {
  const first = buildNetworkGraph({ root: 'ROOT', peers: peersOf([['A111111111111111111111111111111111111111', peer([flow('a1', 'in')], [])]]) });
  const later = buildNetworkGraph({ root: 'ROOT', peers: peersOf([
    ['A111111111111111111111111111111111111111', peer([flow('a1', 'in')], [])],
    ['B222222222222222222222222222222222222222', peer([], [flow('b1', 'out')])],
  ]) });
  assert.equal(first.nodes.length, 1);
  assert.equal(later.nodes.length, 2);
  assert.ok(later.nodes.every(node => node.id.startsWith('A1') || node.id.startsWith('B2')));
  assert.equal(later.edges.length, 2);
});

await test('11. completed data before the sequence ends is offered immediately', () => {
  const cinematic = read('src/components/trace/EnterGrid.jsx');
  assert.doesNotMatch(cinematic, /running/, 'the sequence never reads retrieval status');
  assert.match(cinematic, /if \(scene\.done\) finish\(\)/, 'it ends on its own clock');
  assert.match(cinematic, /Evidence retrieved\. Results are ready now\./);
  assert.match(cinematic, /onOpenResults/);
  const run = read('src/components/trace/TraceRun.jsx');
  assert.match(run, /onOpenResults=\{\(\) => \{ setGridDone\(true\); setGridMounted\(false\); setStage\('workspace'\); \}\}/);
});

await test('12. the sequence is skippable at any moment', () => {
  const cinematic = read('src/components/trace/EnterGrid.jsx');
  assert.match(cinematic, /Skip cinematic/);
  assert.match(cinematic, /skip\(\) \{ finish\(\); \}/);
  assert.match(cinematic, /control\.current\?\.skip\(\)/);
});

await test('13. replaying the visualisation makes no request', () => {
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.match(stage, /setReplay\(value => value \+ 1\)/);
  for (const file of ['src/components/trace/network/NetworkStage.jsx', 'src/components/trace/network/NetworkCanvas.jsx', 'src/lib/network-graph.js', 'src/lib/network-layout.js']) {
    assert.doesNotMatch(read(file), /fetch\(|base44|useQuery|useServerFn/, `${file} stays local`);
  }
});

await test('14. a reopened investigation does not replay the cinematic', () => {
  assert.equal(introFor({ fresh: true, pages: 0, busy: false }), INTRO.CINEMATIC);
  assert.equal(introFor({ fresh: true, pages: 4, busy: false }), INTRO.NONE);
  assert.equal(introFor({ fresh: false, pages: 0, busy: false }), INTRO.NONE);
  assert.equal(introFor({ fresh: false, pages: 9, busy: true }), INTRO.RECONNECT);
});

await test('15. pausing and resuming cannot disturb the presentation', () => {
  const lifecycle = read('src/lib/presentation-lifecycle.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(lifecycle, /busy|remaining|stopped|priced|checkpoint/, 'the sequence knows nothing about the run');
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.match(stage, /running = false/, 'the network only uses the flag to pace its motion');
  assert.doesNotMatch(stage, /running[^\n]*setSelected|setOwn\(null\)/, 'a pause never clears the selection');
});

await test('16. reduced motion still delivers the whole network', () => {
  const reduced = sceneFor(0, { reduced: true });
  assert.equal(reduced.done, true);
  assert.equal(reduced.id, PRESENTATION.INTERACTIVE);
  assert.match(read('src/components/trace/network/NetworkCanvas.jsx'), /prefers-reduced-motion/);
  assert.match(read('src/components/trace/EnterGrid.jsx'), /prefers-reduced-motion/);
  assert.match(read('src/components/trace/network/NetworkCanvas.jsx'), /if \(!reduced\) \{/, 'no packets are animated');
});

// --- 4. layout and interaction ---------------------------------------------
await test('17. a resize re-frames the network without reshuffling it', () => {
  const nodes = sizedNodes(buildNetworkGraph({ root: 'ROOT', peers: many }).nodes.slice(0, 40));
  const small = layoutNetwork({ nodes, clusters: [], width: 480, height: 320 });
  const large = layoutNetwork({ nodes, clusters: [], width: 1200, height: 900 });
  assert.notEqual(small.positions.get(nodes[0].id).x, large.positions.get(nodes[0].id).x);
  const again = layoutNetwork({ nodes, clusters: [], width: 1200, height: 900 });
  assert.deepEqual([...again.positions.entries()], [...large.positions.entries()], 'positions are deterministic');
  const zoomed = fitCamera(large, { width: 480, height: 320 });
  assert.ok(zoomed.zoom > 0 && zoomed.zoom <= 2.2, 'the camera fits the frame');
  assert.ok(large.bounds.width > 0 && large.bounds.height > 0);
});

await test('18. a selection survives new pages arriving', () => {
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.match(stage, /const \[own, setOwn\] = useState\(null\)/);
  assert.doesNotMatch(stage, /useEffect\(\(\) => \{ setOwn\(null\)/, 'nothing resets it when the graph changes');
  const before = buildNetworkGraph({ root: 'ROOT', peers: twoWay });
  const picked = before.nodes.find(node => node.direction === 'both').id;
  const grown = buildNetworkGraph({ root: 'ROOT', peers: peersOf([...twoWay, ['Late444444444444444444444444444444444444', peer([], [flow('z1', 'out')])]]) });
  assert.ok(grown.nodes.some(node => node.id === picked), 'the selected wallet is still there to stay selected');
  assert.equal(grown.nodes.length, before.nodes.length + 1);
});

await test('19. no evidence is fabricated', () => {
  const graph = buildNetworkGraph({ root: 'ROOT', peers: twoWay });
  const ids = new Set(['ROOT', ...graph.nodes.map(node => node.id)]);
  assert.ok(graph.edges.every(edge => ids.has(edge.from) && ids.has(edge.to)), 'every edge ends on a real node');
  assert.ok(graph.edges.every(edge => edge.refs.length > 0), 'every edge carries retrieved legs');
  assert.equal(graph.edges.length, graph.nodes.reduce((sum, node) => sum + (node.inCount ? 1 : 0) + (node.outCount ? 1 : 0), 0));
  assert.ok(graph.nodes.every(node => node.count > 0), 'a node only exists when a transfer does');
  const canvas = read('src/components/trace/network/NetworkCanvas.jsx');
  assert.doesNotMatch(canvas, /Math\.random/, 'positions and packets are deterministic');
  assert.match(canvas, /Motion is a representation of[\s\S]{0,40}observed transfers/);
  assert.match(read('src/components/trace/network/NetworkLegend.jsx'), /not live blockchain activity/);
});

await test('20. node size never treats an unpriced wallet as zero', () => {
  const node = { count: 4, txCount: 2, valued: false, usd: null };
  assert.equal(sizeOf(node, 'value'), null);
  assert.equal(sizeOf(node, 'transfers'), 4);
  const sized = sizedNodes([node], 'value')[0];
  assert.equal(sized.size, 4, 'it falls back to transfers');
  assert.equal(sized.sizedBy, 'transfers');
  const priced = { count: 4, txCount: 2, valued: true, usd: 250 };
  assert.equal(sizeOf(priced, 'value'), 250);
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.match(stage, /No priced legs in this capture yet/);
});

await test('21. reveal order is stable and reaches every node', () => {
  const discovering = { id: PRESENTATION.DISCOVERING, index: 3, progress: 0.5 };
  const values = Array.from({ length: 20 }, (_, i) => revealProgress(discovering, i, 20));
  assert.deepEqual(values, [...values].sort((a, b) => b - a), 'earlier nodes lead');
  assert.ok(values.every(value => value >= 0 && value <= 1));
  assert.equal(revealProgress({ id: PRESENTATION.REVEALING, index: 5, progress: 0.2 }, 19, 20), 1);
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);