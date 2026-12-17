// Executable checks for Phase 2.5D.2: the workspace network draws the same
// population the investigation holds, a display setting never changes that
// population, and the shared canvas fits inside the space its controls leave.
// Run with: node src/tests/phase25d2.test.mjs
import assert from 'node:assert/strict';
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
    contents: `export * from '@/lib/network-view';
export * from '@/lib/network-graph';
export * from '@/lib/network-layout';
export { readPanel } from '@/components/trace/workspace/TraceIntelligencePanel';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  DEFAULT_FILTERS, WALLET_LIMITS, limitPerDirection, networkView, passesFilters, sizeNodes, labelSet,
} = mod;
const { buildNetworkGraph, aggregateNodes } = mod;
const { fitCamera, layoutNetwork, pickNode, pointInView } = mod;
const { readPanel } = mod;

const checks = [];
const check = (name, fn) => {
  try { fn(); checks.push([name, true]); } catch (error) { checks.push([name, false, error.message]); }
};

// A peer map the shape the trace produces: address keyed, legs in each direction.
const peer = (inCount, outCount) => ({
  in: Array.from({ length: inCount }, (_, i) => ({ t: { sig: `in-${i}`, time: 1000 + i }, token: 'SOL', units: '1', decimals: 9 })),
  out: Array.from({ length: outCount }, (_, i) => ({ t: { sig: `out-${i}`, time: 2000 + i }, token: 'SOL', units: '1', decimals: 9 })),
});

const peers = new Map();
for (let i = 0; i < 60; i += 1) peers.set(`addr${String(i).padStart(2, '0')}`, peer(i % 5, (i * 2) % 7));
const graph = buildNetworkGraph({ root: 'root', peers });
const priced = [
  { address: 'addr00', inUsd: 5000, outUsd: 0, pricedIn: 1, pricedOut: 0, unpricedIn: 0, unpricedOut: 0 },
  { address: 'addr01', inUsd: 0, outUsd: 900, pricedIn: 0, pricedOut: 2, unpricedIn: 0, unpricedOut: 0 },
];
const pricedGraph = buildNetworkGraph({ root: 'root', peers, priced });

check('the population is the retrieved counterparties, not the display limit', () => {
  const view = networkView({ graph, limit: 15 });
  assert.equal(view.counts.discovered, 60);
  assert.ok(view.counts.displayed < 60);
});

check('the wallet limit is applied per direction', () => {
  const nodes = graph.nodes;
  const inbound = nodes.filter(node => node.inCount > 0);
  const outbound = nodes.filter(node => node.outCount > 0);
  const shown = limitPerDirection(nodes, 15);
  const shownIn = shown.filter(node => node.inCount > 0).length;
  const shownOut = shown.filter(node => node.outCount > 0).length;
  assert.equal(shownIn, Math.min(15, inbound.length));
  assert.equal(shownOut, Math.min(15, outbound.length));
  // The union, so a bidirectional wallet is drawn once.
  assert.equal(new Set(shown.map(node => node.id)).size, shown.length);
});

check('Top 30 and All keep the same per-direction meaning', () => {
  assert.equal(limitPerDirection(graph.nodes, 30).length >= limitPerDirection(graph.nodes, 15).length, true);
  assert.equal(limitPerDirection(graph.nodes, 0).length, graph.nodes.length);
  assert.deepEqual(WALLET_LIMITS.map(option => option.id), [15, 30, 0]);
});

check('a display filter never changes the discovered population', () => {
  const filtered = networkView({ graph, limit: 0, filters: { ...DEFAULT_FILTERS, out: false } });
  assert.equal(filtered.counts.discovered, 60);
  assert.ok(filtered.counts.excluded > 0);
  assert.equal(filtered.counts.filtered, graph.nodes.filter(node => node.direction !== 'out').length);
});

check('an unpriced relationship is never filtered out by a value setting', () => {
  const valued = networkView({ graph: pricedGraph, limit: 0, sizeBy: 'value' });
  assert.equal(valued.nodes.length, pricedGraph.nodes.length);
  const unpriced = valued.nodes.filter(node => node.usd === null);
  assert.ok(unpriced.length > 0);
  assert.ok(unpriced.every(node => node.sizedBy === 'transfers' && node.size > 0));
});

check('historical USD sizes a node without letting it dominate the subject', () => {
  const nodes = sizeNodes(pricedGraph.nodes, 'value');
  const biggest = Math.max(...nodes.map(node => node.size));
  assert.ok(biggest <= 25, 'a node size stays inside the bounded scale');
  const rich = nodes.find(node => node.id === 'addr00');
  const poor = nodes.find(node => node.id === 'addr02');
  assert.ok(rich.size > poor.size);
});

check('smart labels keep the selected wallet and recognised entities first', () => {
  const nodes = graph.nodes.map((node, index) => ({ ...node, label: index === 40 ? 'Binance' : null }));
  const ids = labelSet({ nodes, mode: 'smart', selected: 'addr02', cap: 6 });
  assert.equal(ids.has('addr02'), true);
  assert.equal(ids.has('addr40'), true);
  assert.ok(ids.size <= 6);
  assert.equal(labelSet({ nodes, mode: 'off' }).size, 0);
  assert.equal(labelSet({ nodes, mode: 'all' }).size, nodes.length);
});

check('infrastructure stays out until it is asked for', () => {
  const node = { id: 'mint', address: 'mint', direction: 'out', inCount: 0, outCount: 3, count: 3 };
  const infra = new Set(['mint']);
  assert.equal(passesFilters(node, DEFAULT_FILTERS, { infra }), false);
  assert.equal(passesFilters(node, { ...DEFAULT_FILTERS, programs: true }, { infra }), true);
});

check('the fitted camera keeps every wallet inside the toolbar and legend', () => {
  const layout = layoutNetwork({ nodes: graph.nodes.slice(0, 30), width: 1200, height: 620 });
  const insets = { top: 46, right: 10, bottom: 66, left: 10 };
  const camera = fitCamera(layout, { width: 1200, height: 620, insets });
  for (const point of layout.positions.values()) {
    const at = pointInView(point, camera, 1200, 620);
    assert.ok(at.x - at.r >= insets.left - 1, `node at ${at.x} clears the left edge`);
    assert.ok(at.y - at.r >= insets.top - 1, `node at ${at.y} clears the toolbar`);
    assert.ok(at.y + at.r <= 620 - insets.bottom + 1, `node at ${at.y} clears the legend`);
  }
});

check('a large investigation is grouped, never dropped', () => {
  const many = new Map();
  for (let i = 0; i < 191; i += 1) many.set(`w${String(i).padStart(3, '0')}`, peer(i % 4, i % 3));
  const big = buildNetworkGraph({ root: 'root', peers: many });
  const all = networkView({ graph: big, limit: 0 });
  assert.equal(all.nodes.length, 191);
  const grouped = aggregateNodes(all.nodes, { limit: 120 });
  assert.equal(grouped.counts.displayed + grouped.counts.aggregated, 191);
  const members = grouped.clusters.reduce((sum, cluster) => sum + cluster.members.length, 0);
  assert.equal(members, grouped.counts.aggregated);
});

check('selection resolves to a wallet in the fitted frame', () => {
  const layout = layoutNetwork({ nodes: graph.nodes.slice(0, 20), width: 900, height: 500 });
  const camera = fitCamera(layout, { width: 900, height: 500, insets: { top: 46, right: 10, bottom: 66, left: 10 } });
  const at = pointInView(layout.positions.get('addr05'), camera, 900, 500);
  assert.equal(pickNode(layout.positions, camera, 900, 500, at.x, at.y)?.id, 'addr05');
});

check('TRACE describes the population it is looking at, and does not send the reader to the same module', () => {
  const panel = readPanel({
    metrics: { counterparties: 191, repeated: 65, pages: 40 },
    selected: null,
    context: { counterparties: { total: 191 } },
    moduleId: 'network',
  });
  assert.match(panel.observation, /191 direct counterparties/);
  assert.match(panel.observation, /65 appear in more than one transfer/);
  assert.notEqual(panel.action.module, 'network');
});

check('TRACE explains the selected relationship instead of the population', () => {
  const panel = readPanel({
    metrics: { counterparties: 191, repeated: 65 },
    selected: { address: 'addr00', in: 3, out: 0 },
    context: { overview: { share: 42, basis: 'historical', direction: 'in', count: 3, inCount: 3, outCount: 0, valued: true, unpriced: 0 } },
    moduleId: 'network',
  });
  assert.match(panel.observation, /42%/);
  assert.equal(panel.action.module, 'transactions');
});

const failed = checks.filter(([, ok]) => !ok);
for (const [name, ok, error] of checks) console.log(`${ok ? 'ok' : 'FAIL'} · ${name}${ok ? '' : ` — ${error}`}`);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed.`);
if (failed.length) process.exit(1);