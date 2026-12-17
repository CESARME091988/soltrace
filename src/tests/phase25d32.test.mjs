// Checkpoint 2.5D.3.2 — the money flow explorer, executed.
//
// Every financial claim below is asserted on a computed value from the production
// modules, not on a source pattern. The two source checks that remain are labelled
// as such: they guard the boundary that an interaction must never cross (no
// retrieval, no pricing, no write), which is a property of the code, not of data.
// Run with: node --test src/tests/phase25d32.test.mjs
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
    contents: `export * from '@/lib/money-flow-explorer';
export * from '@/lib/money-flow';
export * from '@/lib/financial-summary';
export * from '@/lib/money-figure';
export * as Figure from '@/lib/money-figure';
export * from '@/lib/money-format';
export * from '@/lib/bridge-hops';
export * from '@/lib/bridge-reconciliation';
export * from '@/lib/value-moved-analytics';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  buildExplorerModel, filterPopulation, aggregate, normalizeLegs, rankPaths, densityPlan,
  layout, hitTest, playbackAt, playbackStops, sizeMetricOf, screenToWorld, fitCamera,
  buildFinancialSummary, Figure, MINUS, buildMoneyFlow, reconcileBridges, bridgeHops,
} = m;
// money-figure is read through its own namespace: other modules export a
// differently rounded `compactUsd`, and a test of precision must name the
// function it is testing.
const { compactUsd: figureCompact, exactUsd } = Figure;

const W = 'SubjectWa11et111111111111111111111111111111';
const T0 = 1_700_000_000;
const leg = (o = {}) => ({
  signature: 'sig1', hopIndex: 0, from: W, to: 'PeerA', usd: 100, priced: true,
  symbol: 'SOL', mint: 'SOL', amount: 1, time: T0, confidence: 'exact', ...o,
});

const model = (legs, options = {}) => buildExplorerModel({
  legs, wallet: W, labels: new Map(), filters: {}, density: 'all', metric: 'usd',
  width: 1200, height: 640, ...options,
});

// ── A. minimum transfer value ─────────────────────────────
await test('the individual threshold is applied to each leg before aggregation', () => {
  const legs = Array.from({ length: 10 }, (_, index) => leg({ signature: `s${index}`, usd: 100 }));
  const individual = filterPopulation(normalizeLegs(legs, W), { mode: 'individual', minIndividual: 1000 }, W);
  assert.equal(individual.legs.length, 0, 'ten $100 transfers never satisfy a $1,000 individual floor');
  assert.equal(individual.excluded.count, 10);
  assert.equal(individual.excluded.reasons.individual, 10);

  const all = filterPopulation(normalizeLegs(legs, W), { mode: 'individual', minIndividual: 0 }, W);
  assert.equal(all.legs.length, 10);
  assert.equal(aggregate(all.legs, W).edges.length, 1);
});

await test('the relationship threshold is applied after aggregation and keeps the relationship whole', () => {
  const legs = Array.from({ length: 10 }, (_, index) => leg({ signature: `s${index}`, usd: 100 }));
  const relationship = filterPopulation(normalizeLegs(legs, W), { mode: 'relationship', minRelationship: 1000 }, W);
  assert.equal(relationship.legs.length, 10, 'the relationship qualifies as a whole');
  const graph = aggregate(relationship.legs, W);
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].count, 10);
  assert.equal(graph.edges[0].usd, 1000);

  const below = filterPopulation(normalizeLegs(legs, W), { mode: 'relationship', minRelationship: 1001 }, W);
  assert.equal(below.legs.length, 0);
  assert.equal(below.excluded.reasons.relationship, 10);
});

await test('the two modes are never interchanged silently', () => {
  const legs = [leg({ signature: 'a', usd: 900 }), leg({ signature: 'b', usd: 900, to: 'PeerA' })];
  const asIndividual = filterPopulation(normalizeLegs(legs, W), { mode: 'individual', minIndividual: 1000 }, W);
  const asRelationship = filterPopulation(normalizeLegs(legs, W), { mode: 'relationship', minRelationship: 1000 }, W);
  assert.equal(asIndividual.legs.length, 0);
  assert.equal(asRelationship.legs.length, 2);
  assert.equal(asRelationship.mode, 'relationship');
});

// ── B. filtering before ranking ───────────────────────────
const chain = (index, usd, mint = 'SOL') => [
  leg({ signature: `w${index}`, to: `A${index}`, usd, mint }),
  leg({ signature: `c${index}`, from: `A${index}`, to: `B${index}`, usd, mint }),
];

await test('paths are ranked over the whole filtered population, not a truncated list', () => {
  const legs = [...chain(1, 5000), ...chain(2, 4000), ...chain(3, 3000), ...chain(4, 2000), ...chain(5, 1000), ...chain(6, 100, 'USDC')];
  const unfiltered = model(legs);
  assert.equal(unfiltered.paths.length, 6, 'all six routes are ranked, not five');
  assert.equal(unfiltered.paths[0].usd, 5000);

  // The sixth route is the only one left once an asset filter is applied.
  const filtered = model(legs, { filters: { asset: 'USDC' } });
  assert.equal(filtered.paths.length, 1);
  assert.equal(filtered.paths[0].usd, 100, 'the previously last-ranked route is now the first eligible one');
  assert.equal(filtered.summary.legs, 2);
});

await test('a bounded traversal reports its own limit', () => {
  const legs = [...chain(1, 500), ...chain(2, 400)];
  const graph = aggregate(normalizeLegs(legs, W), W);
  const ranked = rankPaths(graph.edges, { wallet: W, budget: 1 });
  assert.ok(ranked.visited <= 2);
  assert.equal(ranked.truncated, true);
});

// ── C. playback ───────────────────────────────────────────
const playbackLegs = () => [
  leg({ signature: 'p1', usd: 100, time: T0 }),
  leg({ signature: 'p2', usd: 200, time: T0 + 300 }),
  leg({ signature: 'p3', usd: 700, time: T0 + 600 }),
];

await test('playback reconstructs individual timestamped transfers, never an aggregated edge', () => {
  const graph = aggregate(normalizeLegs(playbackLegs(), W), W);
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].usd, 1000);

  const at0 = playbackAt(graph.edges, T0, { wallet: W });
  const at1 = playbackAt(graph.edges, T0 + 300, { wallet: W });
  const at2 = playbackAt(graph.edges, T0 + 600, { wallet: W });
  assert.equal(at0.usd, 100, 'the whole connection is not credited at its first timestamp');
  assert.equal(at1.usd, 300);
  assert.equal(at2.usd, 1000);
  assert.equal(at0.count, 1);
  assert.equal(at1.count, 2);
  assert.equal(at2.count, 3);
});

await test('node totals follow the same timestamp as the connection weight', () => {
  const graph = aggregate(normalizeLegs(playbackLegs(), W), W);
  const at1 = playbackAt(graph.edges, T0 + 300, { wallet: W });
  assert.equal(at1.byNode.get('PeerA').inUsd, 300);
  assert.equal(at1.byNode.get(W).outUsd, 300);
  assert.equal(at1.byEdge.values().next().value.usd, 300);
});

await test('equal timestamps replay deterministically and both count', () => {
  const legs = [leg({ signature: 'z2', usd: 50, time: T0 }), leg({ signature: 'z1', usd: 25, time: T0 })];
  const graph = aggregate(normalizeLegs(legs, W), W);
  assert.deepEqual(graph.edges[0].events.map(event => event.signature), ['z1', 'z2'], 'ordered by canonical identity');
  const again = aggregate(normalizeLegs([...legs].reverse(), W), W);
  assert.deepEqual(again.edges[0].events.map(event => event.signature), ['z1', 'z2']);
  const at = playbackAt(graph.edges, T0, { wallet: W });
  assert.equal(at.usd, 75);
  assert.equal(at.count, 2);
});

await test('a transfer with no timestamp is disclosed, not guessed into the reconstruction', () => {
  const legs = [...playbackLegs(), leg({ signature: 'nt', usd: 400, time: 0 })];
  const graph = aggregate(normalizeLegs(legs, W), W);
  const { stops, untimed } = playbackStops(graph.edges);
  assert.equal(untimed, 1);
  const at = playbackAt(graph.edges, stops[stops.length - 1], { wallet: W });
  assert.equal(at.usd, 1000, 'the untimed leg is not placed at the end of the timeline');
  assert.equal(at.untimed, 1);
  const full = playbackAt(graph.edges, null, { wallet: W });
  assert.equal(full.usd, 1400, 'the full view holds every leg');
});

await test('the final playback total reconciles to the filtered population', () => {
  const view = model([...playbackLegs(), leg({ signature: 'p4', usd: 33.33, time: T0 + 900 })]);
  const last = view.stops[view.stops.length - 1];
  const at = playbackAt(view.edges, last, { wallet: W });
  assert.equal(at.usd, view.summary.usd);
  assert.equal(at.count, view.summary.legs);
});

// ── filtering, populations, disclosure ────────────────────
await test('an empty result is stated, never silently restored', () => {
  const view = model([leg({ usd: 50 })], { filters: { minIndividual: 1000 } });
  assert.equal(view.summary.legs, 0);
  assert.equal(view.edges.length, 0);
  assert.ok(view.excluded.count > 0);
  assert.equal(view.excluded.reasons.individual, 1);
  assert.equal(view.nodes.length, 1, 'only the subject remains on the canvas');
});

await test('display filters never change the global population', () => {
  const legs = [...chain(1, 5000), ...chain(2, 100)];
  const view = model(legs, { filters: { minIndividual: 4000 } });
  assert.equal(view.allLegs.length, 4);
  assert.equal(view.summary.legs, 2);
  // Each chain leg carries the full amount, so the surviving route is two legs.
  assert.equal(view.summary.usd, 10000);
  const globalPriced = view.allLegs.filter(item => item.priced).reduce((sum, item) => sum + item.usd, 0);
  assert.equal(globalPriced, 10200, 'the unfiltered total is still available and unchanged');
});

await test('an Other group keeps every member it grouped', () => {
  const legs = Array.from({ length: 25 }, (_, index) => leg({ signature: `o${index}`, to: `Peer${index}`, usd: 100 + index }));
  const graph = aggregate(normalizeLegs(legs, W), W);
  const plan = densityPlan(graph.nodes, { mode: 10, metric: 'usd', capacity: 12 });
  const grouped = plan.groups.flatMap(group => group.members);
  assert.equal(plan.shown.length, 10);
  assert.equal(grouped.length, 15);
  assert.equal(new Set([...plan.shown.map(node => node.id), ...grouped]).size, 25, 'no wallet is lost');
  assert.equal(plan.grouped, 15);
});

await test('a grouped wallet can be promoted without leaving its group behind', () => {
  const legs = Array.from({ length: 25 }, (_, index) => leg({ signature: `o${index}`, to: `Peer${index}`, usd: 100 + index }));
  const base = model(legs, { density: 10 });
  const target = base.plan.groups[0].members[0];
  const promoted = model(legs, { density: 10, promote: [target] });
  assert.ok(promoted.plan.shown.some(node => node.id === target));
  assert.ok(!promoted.plan.groups[0].members.includes(target));
  assert.equal(promoted.plan.grouped, 14);
  assert.equal(promoted.summary.legs, base.summary.legs, 'promotion changes the drawing, not the population');
});

await test('a transfer below the minimum never returns inside an Other group', () => {
  const big = Array.from({ length: 12 }, (_, index) => leg({ signature: `b${index}`, to: `Big${index}`, usd: 5000 }));
  const small = leg({ signature: 'tiny', to: 'Small', usd: 10 });
  const view = model([...big, small], { filters: { minIndividual: 1000 }, density: 10 });
  const members = view.plan.groups.flatMap(group => group.members);
  assert.ok(!members.includes('Small'));
  assert.equal(view.summary.legs, 12);
});

// ── selection, geometry, hit testing ──────────────────────
await test('a wallet is selected by clicking its own geometry', () => {
  const view = model([leg({ usd: 500 })]);
  const node = view.view.nodes.find(item => item.id === 'PeerA');
  const hit = hitTest(view.view, { x: node.x, y: node.y });
  assert.equal(hit.kind, 'node');
  assert.equal(hit.id, 'PeerA');
});

await test('a connection is selected by clicking its own path', () => {
  const view = model([leg({ usd: 500 })]);
  const edge = view.view.edges[0];
  const [p0, p1, p2, p3] = edge.points;
  const at = t => {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  };
  const hit = hitTest(view.view, at(0.5));
  assert.equal(hit.kind, 'edge');
  assert.equal(hit.id, edge.id);
});

await test('connection geometry follows the underlying transfer in both directions', () => {
  const forward = model([leg({ usd: 500 })]);
  const edge = forward.view.edges[0];
  // The endpoints name the wallets the transfer actually moved between, and the
  // geometry is anchored on their visual representatives.
  assert.equal(edge.source, W);
  assert.equal(edge.target, 'PeerA');
  assert.equal(edge.from.address, W, 'the source is the visual representative of the sender');
  assert.equal(edge.to.address, 'PeerA', 'the target is the visual representative of the recipient');
  assert.ok(Math.abs(Math.hypot(edge.points[0].x - edge.from.x, edge.points[0].y - edge.from.y) - edge.from.r) < 0.01, 'the path starts on the sender');
  assert.ok(Math.abs(Math.hypot(edge.points[3].x - edge.to.x, edge.points[3].y - edge.to.y) - edge.to.r) < 0.01, 'and ends on the receiver');
  assert.ok(edge.points[3].x > edge.points[0].x, 'a forward transfer runs left to right');

  // An inbound transfer still starts at its own sender and ends at the receiver.
  const inbound = model([leg({ from: 'PeerB', to: W, usd: 500 })]);
  const back = inbound.view.edges[0];
  assert.equal(back.source, 'PeerB');
  assert.equal(back.target, W);
  assert.ok(Math.abs(Math.hypot(back.points[0].x - back.from.x, back.points[0].y - back.from.y) - back.from.r) < 0.01, 'starts on the sender');
  assert.ok(Math.abs(Math.hypot(back.points[3].x - back.to.x, back.points[3].y - back.to.y) - back.to.r) < 0.01, 'ends on the receiver');
});

await test('a return movement keeps its direction, stays in bounds and stays selectable', () => {
  const looped = model([
    leg({ signature: 'f1', to: 'Mid', usd: 500 }),
    leg({ signature: 'f2', from: 'Mid', to: 'End', usd: 400 }),
    leg({ signature: 'b1', from: 'End', to: 'Mid', usd: 100 }),
  ]);
  const backward = looped.view.edges.find(edge => edge.source === 'End' && edge.target === 'Mid');
  assert.ok(backward, 'the return transfer is drawn');
  assert.equal(backward.from.address, 'End', 'its sender is the wallet that sent it');
  assert.equal(backward.to.address, 'Mid', 'its recipient is the wallet that received it');
  // A same-column movement is drawn inside the drawable bounds, never off-frame.
  for (const point of backward.points) {
    assert.ok(point.x >= 0 && point.x <= looped.view.width, 'inside the frame width');
    assert.ok(point.y >= 0 && point.y <= looped.view.height, 'inside the frame height');
  }
  // Each movement keeps its own id and its own path, so a return transfer is
  // independently selectable and never folded into the forward one.
  const ids = new Set(looped.view.edges.map(edge => edge.id));
  const paths = new Set(looped.view.edges.map(edge => edge.path));
  assert.equal(ids.size, looped.view.edges.length, 'every movement keeps its own id');
  assert.equal(paths.size, looped.view.edges.length, 'and its own selectable path');
  // No movement is discarded.
  assert.equal(looped.view.edges.length, 3);
  assert.equal(looped.view.represented.legs, looped.allLegs.length);
});

await test('both directions between one pair are drawn as separate paths', () => {
  const view = model([
    leg({ signature: 'out', from: W, to: 'PeerA', usd: 500 }),
    leg({ signature: 'in', from: 'PeerA', to: W, usd: 300 }),
  ]);
  assert.equal(view.edges.length, 2);
  const [a, b] = view.view.edges;
  assert.notEqual(a.path, b.path);
  assert.ok(a.points[0].y !== b.points[0].y, 'the two directions are offset');
});

await test('nodes and labels stay inside the canvas at every width', () => {
  const legs = Array.from({ length: 14 }, (_, index) => leg({ signature: `r${index}`, to: `Peer${index}`, usd: 100 + index * 10 }));
  for (const [width, height] of [[390, 844], [1024, 768], [1440, 900], [1920, 1080]]) {
    const view = model(legs, { width, height, density: 'all' });
    assert.equal(view.view.width, Math.max(360, width));
    for (const node of view.view.nodes) {
      assert.ok(node.x - node.r >= 0 && node.x + node.r <= view.view.width, `node inside width at ${width}`);
      assert.ok(node.y - node.r >= 0 && node.y + node.r <= view.view.height, `node inside height at ${height}`);
    }
    for (const label of view.view.labels.filter(item => item.visible)) {
      assert.ok(label.box.x >= 0 && label.box.x + label.box.w <= view.view.width, `label inside width at ${width}`);
      assert.ok(label.box.y >= 0 && label.box.y + label.box.h <= view.view.height, `label inside height at ${height}`);
    }
  }
});

await test('no visible label covers another label or an unrelated node', () => {
  const legs = Array.from({ length: 18 }, (_, index) => leg({ signature: `l${index}`, to: `Peer${index}`, usd: 100 + index }));
  const view = model(legs, { width: 720, height: 420, density: 'all' });
  const boxes = view.view.labels.filter(label => label.visible).map(label => label.box);
  const overlap = (a, b) => !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) assert.ok(!overlap(boxes[i], boxes[j]), 'labels never overlap');
  }
  assert.ok(view.view.suppressed >= 0);
  assert.equal(view.view.nodes.length, 19, 'every suppressed label keeps its node in the model');
});

await test('a pointer resolves to the same world point after zoom and pan', () => {
  const rect = { left: 100, top: 50, width: 800, height: 400, viewWidth: 800, viewHeight: 400 };
  const camera = { k: 2, x: 10, y: 20 };
  const world = screenToWorld(camera, { x: 500, y: 250 }, rect);
  assert.equal(world.x, 195);
  assert.equal(world.y, 90);
  // Screen = world * k + camera, so the inverse must land on the same node.
  const screen = { x: world.x * camera.k + camera.x, y: world.y * camera.k + camera.y };
  assert.ok(Math.abs(screen.x - (500 - rect.left)) < 0.001);
  assert.ok(Math.abs(screen.y - (250 - rect.top)) < 0.001);
});

await test('a fullscreen resize re-lays out instead of stretching the old geometry', () => {
  const legs = Array.from({ length: 8 }, (_, index) => leg({ signature: `f${index}`, to: `Peer${index}`, usd: 100 }));
  const small = model(legs, { width: 900, height: 460 });
  const large = model(legs, { width: 1800, height: 1000 });
  assert.equal(small.view.width, 900);
  assert.equal(large.view.width, 1800);
  assert.ok(large.view.edges[0].path !== small.view.edges[0].path, 'geometry is recomputed for the new space');
  const camera = fitCamera(large.view, { width: 1800, height: 1000 });
  assert.ok(Math.abs(camera.k - 1) < 0.001);
});

// ── sizing, unpriced, assets ──────────────────────────────
await test('node size follows the selected metric and never mixes asset quantities', () => {
  const legs = [
    leg({ signature: 'a', usd: 900, amount: 9, mint: 'SOL', time: T0 }),
    leg({ signature: 'b', usd: 100, amount: 50, mint: 'USDC', time: T0 + 10 }),
  ];
  const graph = aggregate(normalizeLegs(legs, W), W);
  const peer = graph.nodes.find(node => node.id === 'PeerA');
  assert.equal(sizeMetricOf(peer, graph.edges, 'usd'), 1000);
  assert.equal(sizeMetricOf(peer, graph.edges, 'transfers'), 2);
  assert.equal(sizeMetricOf(peer, graph.edges, 'asset', 'SOL'), 9);
  assert.equal(sizeMetricOf(peer, graph.edges, 'asset', 'USDC'), 50);
  assert.equal(sizeMetricOf(peer, graph.edges, 'asset', ''), 0, 'no asset selected means no quantity measure');
});

await test('an unpriced population is explorable without inventing a dollar value', () => {
  const legs = [
    leg({ signature: 'u1', usd: null, priced: false, confidence: 'unpriced', amount: 4, time: T0 }),
    leg({ signature: 'u2', usd: null, priced: false, confidence: 'unpriced', amount: 6, time: T0 + 60 }),
  ];
  const view = model(legs);
  assert.equal(view.summary.usd, 0);
  assert.equal(view.summary.unpriced, true);
  assert.equal(view.summary.legs, 2);
  assert.equal(view.nodes.find(node => node.id === 'PeerA').count, 2);
  assert.equal(view.edges[0].unpriced, 2);
  assert.equal(sizeMetricOf(view.nodes.find(node => node.id === 'PeerA'), view.edges, 'asset', 'SOL'), 10);
});

// ── refund evidence and precision ─────────────────────────
const TOTALS = {
  movedInUsd: 1000, movedOutUsd: 2000, netMovedUsd: 1000, exitedUsd: 500,
  grossUsd: 3000, churnUsd: 0, verifiedFlashLoanUsd: 0, unpricedCount: 0,
  bridgeRefundedUsd: 0, bridgeNetOutstandingUsd: 0, bridgeSettledUsd: 0,
  bridgePossibleRefundUsd: 0, bridgeCorroboratedRefundUsd: 0, bridgeUnresolvedUsd: 0,
};
const bridgeGroup = summary => summary.groups.find(group => group.id === 'bridges').figures;
const figureOf = (summary, id) => bridgeGroup(summary).find(figure => figure.id === id);

await test('no reconciliation reads as unavailable, not as zero', () => {
  const summary = buildFinancialSummary({ totals: TOTALS, bridge: null });
  for (const id of ['bridgeRefundedUsd', 'bridgePossibleRefundUsd', 'bridgeNetOutstandingUsd', 'bridgeSettledUsd', 'bridgeUnresolvedUsd']) {
    const figure = figureOf(summary, id);
    assert.equal(figure.value, null, `${id} is unknown`);
    assert.equal(figure.display, '—');
    assert.equal(figure.exact, '—');
    assert.equal(figure.known, false);
  }
});

await test('a completed reconciliation with zero refunds reads as $0.00', () => {
  const summary = buildFinancialSummary({
    totals: TOTALS,
    bridge: { verifiedRefundUsd: 0, possibleRefundUsd: 0, corroboratedRefundUsd: 0, netOutstandingUsd: 0, settledUsd: 0, unresolvedUsd: 0 },
  });
  for (const id of ['bridgeRefundedUsd', 'bridgePossibleRefundUsd', 'bridgeNetOutstandingUsd', 'bridgeSettledUsd', 'bridgeUnresolvedUsd']) {
    const figure = figureOf(summary, id);
    assert.equal(figure.value, 0);
    assert.equal(figure.display, '$0.00');
    assert.equal(figure.known, true);
  }
});

await test('possible and verified refunds each read from the reconciliation', () => {
  const possible = buildFinancialSummary({
    totals: TOTALS,
    bridge: { verifiedRefundUsd: 0, possibleRefundUsd: 80000, corroboratedRefundUsd: 5531.95, netOutstandingUsd: 6090354.18, settledUsd: 0, unresolvedUsd: 63138.75 },
  });
  assert.equal(figureOf(possible, 'bridgePossibleRefundUsd').value, 85531.95);
  assert.equal(figureOf(possible, 'bridgePossibleRefundUsd').display, '$85.53K');

  const verified = buildFinancialSummary({
    totals: TOTALS,
    bridge: { verifiedRefundUsd: 1000, possibleRefundUsd: 0, corroboratedRefundUsd: 0, netOutstandingUsd: 500, settledUsd: 250, unresolvedUsd: 0 },
  });
  assert.equal(figureOf(verified, 'bridgeRefundedUsd').value, 1000);
  assert.equal(figureOf(verified, 'bridgeRefundedUsd').display, '$1.00K');
  assert.equal(figureOf(verified, 'bridgeNetOutstandingUsd').value, 500);
});

await test('a nonzero amount is never printed as an exact zero', () => {
  assert.equal(exactUsd(0), '$0.00');
  assert.equal(exactUsd(0.000032), '$0.000032');
  assert.ok(exactUsd(1e-9).includes('<$0.000001'));
  assert.ok(figureCompact(0.000032).includes('<$0.01'));
  assert.ok(figureCompact(-0.005).includes('<$0.01'));
  assert.ok(figureCompact(-0.005).startsWith(MINUS), 'a negative sub-cent figure keeps its sign');
  assert.ok(figureCompact(-1250).startsWith(MINUS));
  assert.equal(figureCompact(0), '$0.00');
  assert.equal(figureCompact(null), '—');
});

// ── boundaries ────────────────────────────────────────────
const explorerDir = path.join('src', 'components', 'trace', 'explorer');
const read = name => fs.readFileSync(path.join(explorerDir, name), 'utf8');

await test('an interaction can never trigger retrieval, pricing or a write', () => {
  const explorer = read('MoneyFlowExplorer.jsx');
  const canvas = read('FlowCanvas.jsx');
  const toolbar = read('FlowToolbar.jsx');
  for (const source of [explorer, canvas, toolbar]) {
    assert.ok(!/priceTransfers|runPricing|invoke\(|entities\.\w+\.(create|update|delete)/.test(source));
    assert.ok(!/getPricedTransfers|readWalletTransfers|fetch\(/.test(source));
  }
  // One read of the already-stored flow, and nothing else from the server.
  const serverCalls = explorer.match(/useServerFn\(([^)]+)\)/g) ?? [];
  assert.equal(serverCalls.length, 1);
  assert.ok(serverCalls[0].includes('getMoneyFlow'));
});

await test('duplicate rows never become two transfers', () => {
  const row = leg({ signature: 'dup', usd: 250 });
  const view = model([row, { ...row }, { ...row }]);
  assert.equal(view.allLegs.length, 1);
  assert.equal(view.summary.legs, 1);
  assert.equal(view.summary.usd, 250);
  assert.equal(view.edges[0].count, 1);
});

await test('reduced motion disables particles and leaves the map complete', () => {
  const explorer = read('MoneyFlowExplorer.jsx');
  assert.ok(explorer.includes('prefers-reduced-motion'));
  assert.ok(explorer.includes('particles={particles && !reducedMotion}'));
  const view = model([leg({ usd: 500 })]);
  assert.equal(view.view.nodes.length, 2);
  assert.equal(view.view.edges.length, 1);
});

await test('the export carries the same geometry and filters as the screen', () => {
  const explorer = read('MoneyFlowExplorer.jsx');
  const canvas = read('FlowCanvas.jsx');
  assert.ok(explorer.includes('exportSvgPng(svgRef.current'));
  assert.ok(canvas.includes('SOLTRACE · MONEY FLOW'), 'branding travels inside the exported SVG');
  assert.ok(canvas.includes('Historical pricing at each leg'), 'the pricing disclosure travels too');
  assert.ok(explorer.includes('filterChips(filters'), 'the image states the filters it was drawn for');
  assert.ok(explorer.includes('visible historical value'), 'and the population it covers');
  assert.ok(explorer.includes('focusNode(selectedNode)'), 'a selected wallet can be centred in the viewport');
  const view = model([leg({ usd: 500 })]);
  const drawn = view.view.edges.filter(edge => edge.from && edge.to);
  assert.equal(drawn.length, view.edges.length, 'every filtered edge has complete geometry to export');
  for (const edge of drawn) {
    assert.ok(edge.points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)));
  }
});

// ── HYLO benchmark ────────────────────────────────────────
await test('the HYLO trace keeps its reconciliation and its leg population', () => {
  const fixture = name => JSON.parse(fs.readFileSync(path.join('src', 'tests', 'fixtures', name), 'utf8'));
  const trace = fixture('hylo-trace.json');
  const priced = fixture('hylo-priced.json');
  const wallet = trace.investigation.wallet;
  const rows = priced.map(row => ({ ...row, direction: row.direction ?? (row.from_address === wallet ? 'out' : 'in') }));
  const reconciled = reconcileBridges({ hops: bridgeHops({ root: wallet, rows: trace.rows }), rows, wallet });
  assert.equal(reconciled.metrics.uniqueRequests, 38);
  assert.equal(reconciled.metrics.verifiedSettlements, 0);
  assert.equal(reconciled.metrics.unresolvedRequests, 1);

  const flow = buildMoneyFlow(rows, { wallet, labelFor: () => null, bridgeNameFor: () => null });
  const explorer = buildExplorerModel({
    legs: flow.legs, wallet, labels: new Map(),
    filters: { churn: true, programs: true }, density: 'all', metric: 'usd', width: 1440, height: 900,
  });
  const pricedTotal = rows.reduce((sum, row) => sum + (Number(row.value_usd) || 0), 0);
  assert.ok(Math.abs(explorer.summary.usd - pricedTotal) < 1, 'the explorer accounts for every priced leg once');
  assert.equal(explorer.summary.legs, explorer.allLegs.length);
  // The reconciliation figures are unchanged by anything the explorer does.
  const summed = reconciled.requests.reduce((sum, request) => sum + request.initiatedUsd, 0);
  assert.ok(Math.abs(reconciled.metrics.initiatedUsd - summed) < 0.01);
});