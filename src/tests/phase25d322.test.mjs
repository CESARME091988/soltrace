// Phase 2.5D.3.2.2 — financial precision, readable entity blocks and scope.
//
// Every check is behavioral: it runs the committed explorer model and asserts
// what the reader is told, what is drawn, and that the two reconcile.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExplorerModel, initialFilters, normalizeLegs, aggregate, playbackAt,
} from '../lib/money-flow-explorer.js';

const W = 'SuBjEcTwAlLeT111111111111111111111111111111';

const leg = (index, from, to, usd, extra = {}) => ({
  signature: `s${index}`, hopIndex: 0, mint: 'SOL', symbol: 'SOL', amount: 1,
  from, to, usd, priced: usd != null, confidence: usd == null ? 'unpriced' : 'exact',
  time: 1000 + index, ...extra,
});

const model = (legs, options = {}) => buildExplorerModel({
  legs, wallet: W, labels: new Map(), filters: { scope: 'context' },
  density: 'all', metric: 'usd', width: 1440, height: 760, ...options,
});

const sum = values => values.reduce((total, value) => total + value, 0);
const near = (actual, expected, tolerance = 1e-9) => Math.abs(actual - expected) <= tolerance;
const overlaps = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);

const incoming = (count, usd) => Array.from({ length: count }, (_, index) => leg(index, `P${index}`, W, usd));

// ── precision ─────────────────────────────────────────────
await test('ten legs of $100.004 keep their precision through aggregation', () => {
  const view = model(incoming(10, 100.004));
  assert.ok(near(view.summary.usd, 1000.04), `summary ${view.summary.usd}`);
  assert.ok(near(sum(view.view.edges.map(edge => edge.usd)), 1000.04), 'the ribbons sum to the summary figure');
  const peer = view.view.nodes.find(node => node.address === 'P0');
  assert.ok(near(peer.usd, 100.004), 'a wallet total keeps the leg value');
});

await test('ten legs of $100.006 sum to $1,000.06', () => {
  const view = model(incoming(10, 100.006));
  assert.ok(near(view.summary.usd, 1000.06));
  assert.ok(near(sum(view.view.edges.map(edge => edge.usd)), 1000.06));
});

await test('a hundred sub-cent legs keep every fraction', () => {
  const view = model(incoming(100, 0.004));
  assert.ok(near(view.summary.usd, 0.4));
  assert.ok(near(sum(view.view.edges.map(edge => edge.usd)), 0.4));
});

await test('dust beside a large movement is not absorbed', () => {
  const view = model([leg(1, 'Big', W, 1_000_000), leg(2, 'Dust', W, 0.004)]);
  assert.ok(near(view.summary.usd, 1_000_000.004), `summary ${view.summary.usd}`);
  assert.ok(near(sum(view.view.edges.map(edge => edge.usd)), 1_000_000.004));
});

await test('a grouped relationship carries the exact sum of its members', () => {
  const legs = incoming(40, 100.004);
  const view = model(legs, { density: 10 });
  const other = view.view.nodes.find(node => node.other);
  assert.ok(other, 'the remainder is grouped');
  assert.ok(near(other.usd, other.wallets * 100.004), `group ${other.usd} for ${other.wallets} wallets`);
  assert.ok(near(sum(view.view.edges.map(edge => edge.usd)), 40 * 100.004), 'value is conserved through grouping');
});

await test('input order never changes a financial total', () => {
  const legs = incoming(12, 100.004);
  const forward = model(legs);
  const reversed = model([...legs].reverse());
  assert.ok(near(forward.summary.usd, reversed.summary.usd));
  assert.ok(near(sum(forward.view.edges.map(edge => edge.usd)), sum(reversed.view.edges.map(edge => edge.usd))));
});

await test('playback reconciles to the filtered population', () => {
  const view = model(incoming(10, 100.004));
  const end = playbackAt(view.view.edges, view.stops[view.stops.length - 1], { wallet: W });
  assert.ok(near(end.usd, view.summary.usd), `playback ${end.usd} against ${view.summary.usd}`);
  assert.equal(end.count, view.legs.length);
});

// ── readable entity blocks ────────────────────────────────
await test('every incoming entity is labelled at 1880 × 870', () => {
  const view = model(incoming(10, 100.004), { width: 1880, height: 870 });
  assert.equal(view.view.nodes.length, 11, 'ten sources and the subject');
  const labels = view.view.labels.filter(label => label.visible);
  assert.equal(labels.length, 11, 'no incoming label is suppressed');
  for (const label of labels) {
    assert.ok(label.box.x >= 0 && label.box.x + label.box.w <= view.view.width, `${label.id} inside width`);
    assert.ok(label.box.y >= 0 && label.box.y + label.box.h <= view.view.height, `${label.id} inside height`);
  }
  const peer = view.view.nodes.find(node => node.address === 'P0');
  assert.equal(peer.lines.length, 3, 'name, address and amount');
  assert.match(peer.lines[0].text, /P0/);
  assert.match(peer.lines[2].text, /\$100\.00/);
});

await test('entity blocks never overlap and stay inside the frame', () => {
  for (const [width, height] of [[390, 844], [1024, 768], [1440, 900], [1920, 1080]]) {
    const view = model(incoming(14, 100.004), { width, height });
    const boxes = view.view.nodes.map(node => node.block);
    for (const box of boxes) {
      assert.ok(box.x >= 0 && box.x + box.w <= view.view.width, `block inside width at ${width}`);
      assert.ok(box.y >= 0 && box.y + box.h <= view.view.height, `block inside height at ${height}`);
    }
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) assert.ok(!overlaps(boxes[i], boxes[j]), `no overlap at ${width}`);
    }
  }
});

await test('a bidirectional wallet keeps one identity and two directional amounts', () => {
  const view = model([
    leg(1, 'PeerB', W, 10),
    leg(2, W, 'PeerB', 11),
  ]);
  const instances = view.view.nodes.filter(node => node.address === 'PeerB');
  assert.equal(instances.length, 2);
  assert.equal(instances[0].id, instances[1].id, 'one canonical wallet');
  assert.notEqual(instances[0].key, instances[1].key, 'two visual instances');
  const amounts = instances.map(node => node.lines[2].text);
  assert.ok(amounts.some(text => /\$10\.00/.test(text)), 'the receiving side shows what it received');
  assert.ok(amounts.some(text => /\$11\.00/.test(text)), 'the sending side shows what it sent');
  assert.equal(view.view.population.bidirectionalInstances, 2);
});

await test('unique wallets and visual instances are counted apart', () => {
  const legs = [];
  let index = 0;
  for (let i = 0; i < 3; i += 1) legs.push(leg(index += 1, `D${i}`, W, 100));
  for (let i = 0; i < 20; i += 1) legs.push(leg(index += 1, `A${i}`, `B${i}`, 5));
  const view = model(legs, { density: 10 });
  const { population } = view.view;
  assert.equal(population.visibleWallets + population.groupedWallets, 43, 'three direct and forty context wallets');
  assert.equal(population.visibleWallets, new Set(view.view.nodes.filter(node => !node.other && !node.subject).map(node => node.address)).size);
  assert.ok(population.visualInstances >= population.visibleWallets);
});

// ── scope ─────────────────────────────────────────────────
await test('direct flow hides context legs without changing the investigation', () => {
  const legs = [];
  let index = 0;
  for (let i = 0; i < 4; i += 1) legs.push(leg(index += 1, `D${i}`, W, 100));
  for (let i = 0; i < 5; i += 1) legs.push(leg(index += 1, `A${i}`, `B${i}`, 5));
  const direct = buildExplorerModel({ legs, wallet: W, labels: new Map(), filters: initialFilters(), density: 'all', metric: 'usd', width: 1440, height: 760 });
  const context = model(legs);
  assert.equal(direct.scope, 'direct');
  assert.equal(direct.legs.length, 4);
  assert.equal(direct.contextHidden, 5);
  assert.equal(context.legs.length, 9);
  assert.equal(context.contextHidden, 0);
  assert.equal(direct.allLegs.length, context.allLegs.length, 'the investigation is the same in both scopes');
  assert.equal(direct.summary.directWallets, context.summary.directWallets);
  assert.ok(direct.summary.usd < context.summary.usd, 'the drawn subtotal follows the scope');
});

await test('the subject block reconciles to the cent', () => {
  const legs = [leg(1, 'P1', W, 100.004), leg(2, 'P2', W, 200.006), leg(3, W, 'R1', 50.005)];
  const view = model(legs);
  const subject = view.view.nodes.find(node => node.subject);
  const received = sum(view.legs.filter(entry => entry.to === W).map(entry => entry.usd));
  const sent = sum(view.legs.filter(entry => entry.from === W).map(entry => entry.usd));
  assert.ok(near(subject.inUsd, received), `subject in ${subject.inUsd} against ${received}`);
  assert.ok(near(subject.outUsd, sent), `subject out ${subject.outUsd} against ${sent}`);
  assert.equal(subject.lines[0].text, 'SUBJECT WALLET');
  assert.match(subject.lines[3].text, /sent/);
});

await test('a priced zero is a known zero, an unpriced leg is not', () => {
  const zero = model([leg(1, 'P', W, 0)]);
  assert.equal(zero.view.edges[0].dashed, false, 'a $0.00 valuation is a priced flow');
  assert.match(zero.view.nodes.find(node => node.address === 'P').lines[2].text, /\$0\.00/);
  const unpriced = model([leg(2, 'P', W, null)]);
  assert.equal(unpriced.view.edges[0].dashed, true);
  assert.match(unpriced.view.nodes.find(node => node.address === 'P').lines[2].text, /unpriced/);
});

await test('a deduplicated leg is never counted twice by the new counters', () => {
  const row = leg(1, 'P', W, 100);
  const view = model([row, { ...row }, { ...row }]);
  assert.equal(view.allLegs.length, 1);
  assert.equal(view.view.edges.length, 1);
  assert.ok(near(view.summary.usd, 100));
  assert.equal(view.summary.directWallets, 1);
});

await test('aggregation is not rounded by the graph layer', () => {
  const legs = Array.from({ length: 10 }, (_, index) => leg(index, 'P', W, 100.004));
  const graph = aggregate(normalizeLegs(legs, W), W);
  assert.equal(graph.edges.length, 1);
  assert.ok(near(graph.edges[0].usd, 1000.04), `edge ${graph.edges[0].usd}`);
  assert.ok(near(graph.nodes.find(node => node.id === 'P').outUsd, 1000.04));
});