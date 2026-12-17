// Phase 2.5D.3.2.1 — the financial map's projection, population and geometry.
//
// These checks are behavioral: they build a synthetic population of 156
// counterparties, run the committed model, and assert what the reader is told
// and what is actually drawn.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExplorerModel, initialFilters, normalizeLegs, playbackAt, pricingState,
} from '../lib/money-flow-explorer.js';

const WALLET = 'SuBjEcTwAlLeT111111111111111111111111111111';

const leg = (index, from, to, usd, extra = {}) => ({
  signature: `sig-${index}`,
  hopIndex: 0,
  mint: 'mint-sol',
  symbol: 'SOL',
  amount: usd / 100,
  from,
  to,
  usd,
  priced: true,
  confidence: 'exact',
  time: 1000 + index,
  ...extra,
});

function population() {
  const legs = [];
  let index = 0;
  for (let i = 0; i < 140; i += 1) legs.push(leg(index += 1, `IN${String(i).padStart(3, '0')}`, WALLET, 1000));
  for (let i = 0; i < 12; i += 1) legs.push(leg(index += 1, WALLET, `OUT${String(i).padStart(3, '0')}`, 500));
  legs.push(leg(index += 1, 'BIDIR', WALLET, 900));
  legs.push(leg(index += 1, WALLET, 'BIDIR', 800));
  // Context accounts that never touch the subject: eight pairs, one paying the
  // other. Most are grouped, so a pair inside one group is internal activity.
  for (let i = 0; i < 20; i += 1) legs.push(leg(index += 1, `CTXA${i}`, `CTXB${i}`, 5));
  return legs;
}

const build = (overrides = {}) => buildExplorerModel({
  legs: population(),
  wallet: WALLET,
  labels: new Map(),
  filters: initialFilters(),
  density: 10,
  metric: 'usd',
  width: 1280,
  height: 520,
  ...overrides,
});

test('an opened investigation leaves the date range unset', () => {
  const filters = initialFilters();
  assert.equal(filters.from, null);
  assert.equal(filters.to, null);
  assert.equal(filters.churn, false);
});

test('a missing USD value is unpriced, never a priced zero', () => {
  const [normalized] = normalizeLegs([{ signature: 's', from: 'a', to: 'b', usd: null }], 'a');
  assert.equal(normalized.usd, null);
  assert.equal(normalized.priced, false);
});

test('pricing availability is read from the legs, not from a caller argument', () => {
  assert.equal(pricingState([]), 'empty');
  assert.equal(pricingState(normalizeLegs([{ signature: 's', from: 'a', to: 'b', usd: null }], 'a')), 'unpriced');
  const mixed = normalizeLegs([
    { signature: 's1', from: 'a', to: 'b', usd: 10 },
    { signature: 's2', from: 'a', to: 'b', usd: null },
  ], 'a');
  assert.equal(pricingState(mixed), 'partial');
  const full = normalizeLegs([{ signature: 's3', from: 'a', to: 'b', usd: 10 }], 'a');
  assert.equal(pricingState(full), 'priced');
});

test('the summary is fully priced when every eligible leg carries a value', () => {
  const model = build();
  assert.equal(model.summary.pricing, 'priced');
  assert.equal(model.summary.unpriced, false);
  assert.equal(model.summary.partial, false);
});

test('the subject is not counted among the direct counterparties', () => {
  const model = build();
  assert.equal(model.summary.direct, 153);
  assert.equal(model.summary.subject, 1);
});

test('context wallets are reported apart from direct counterparties', () => {
  const model = build();
  assert.equal(model.summary.context, 40);
  assert.equal(model.summary.direct, 153);
});

test('a grouped wallet is projected onto Other instead of being dropped', () => {
  const model = build();
  const sources = model.view.edges.filter(edge => edge.to.column === 'subject');
  assert.ok(sources.length > 0, 'incoming ribbons exist');
  const toOther = sources.filter(edge => edge.from.other);
  assert.ok(toOther.length > 0, 'the grouped counterparties are drawn as a ribbon');
  assert.ok(toOther[0].usd > 0);
});

test('no eligible transfer is lost by the projection', () => {
  const model = build();
  const drawn = model.view.edges.reduce((sum, edge) => sum + edge.events.length, 0);
  const internal = model.view.represented.internalLegs;
  assert.equal(drawn + internal, model.legs.length);
  assert.equal(model.view.represented.legs, model.legs.length);
});

test('financial value is conserved through grouping', () => {
  const model = build();
  const drawn = model.view.edges.reduce((sum, edge) => sum + edge.usd, 0);
  const internal = model.view.internal.reduce((sum, entry) => sum + entry.usd, 0);
  const total = model.legs.reduce((sum, entry) => sum + (entry.usd ?? 0), 0);
  assert.ok(Math.abs(drawn + internal - total) < 0.02);
});

test('a movement inside one group is disclosed as internal, not drawn as a flow', () => {
  const model = build({ filters: { ...initialFilters(), scope: 'context' } });
  assert.ok(model.view.internal.length > 0);
  const ids = new Set(model.view.edges.map(edge => edge.id));
  for (const entry of model.view.internal) assert.ok(!ids.has(`${entry.nodeId}>${entry.nodeId}`));
});

test('a bidirectional counterparty is drawn once per side, sharing one address', () => {
  const model = build();
  const aliases = model.view.nodes.filter(node => node.address === 'BIDIR');
  assert.equal(aliases.length, 2);
  // One canonical identity, two column instances.
  assert.equal(aliases[0].id, aliases[1].id);
  assert.notEqual(aliases[0].key, aliases[1].key);
  assert.notEqual(aliases[0].column, aliases[1].column);
});

test('promoting a grouped member moves it out of Other without changing the totals', () => {
  const before = build();
  const group = before.view.nodes.find(node => node.column === 'sources' && node.other);
  const member = group.members[0];
  const after = build({ promote: [member] });
  const afterGroup = after.view.nodes.find(node => node.column === 'sources' && node.other);
  assert.ok(afterGroup.wallets < group.wallets);
  assert.ok(after.view.nodes.some(node => node.address === member && !node.other));
  const value = view => view.view.edges.reduce((sum, edge) => sum + edge.usd, 0)
    + view.view.internal.reduce((sum, entry) => sum + entry.usd, 0);
  assert.ok(Math.abs(value(before) - value(after)) < 0.02);
  assert.equal(after.view.represented.legs, before.view.represented.legs);
});

test('the drawn population counts the subject, named wallets and Other groups separately', () => {
  const model = build();
  const population_ = model.view.population;
  assert.equal(population_.subject, 1);
  assert.ok(population_.otherNodes > 0);
  assert.ok(population_.grouped > population_.otherNodes);
  assert.equal(population_.shown + population_.otherNodes + 1, model.view.nodes.length);
});

test('every visible label stays inside the measured frame', () => {
  const model = build();
  const { width, height } = model.view;
  for (const label of model.view.labels.filter(item => item.visible)) {
    assert.ok(label.box.x >= 0, `${label.id} left`);
    assert.ok(label.box.y >= 0, `${label.id} top`);
    assert.ok(label.box.x + label.box.w <= width, `${label.id} right`);
    assert.ok(label.box.y + label.box.h <= height, `${label.id} bottom`);
  }
});

test('ribbons are closed shapes whose width carries the value', () => {
  const model = build();
  assert.ok(model.view.edges.length > 0);
  for (const edge of model.view.edges) {
    assert.match(edge.ribbon, /^M[^Z]+Z$/);
    assert.ok(edge.width >= 3);
  }
  const sorted = [...model.view.edges].sort((a, b) => b.usd - a.usd);
  assert.ok(sorted[0].width >= sorted[sorted.length - 1].width);
});

test('clearing the dates keeps the whole population', () => {
  const cleared = build({ filters: { ...initialFilters(), from: null, to: null } });
  // The date filter is a filter, so it is measured on the whole eligible
  // population; the direct scope is a display choice made later.
  assert.equal(cleared.allLegs.length, population().length);
  assert.equal(cleared.legs.length, cleared.allLegs.length - cleared.contextHidden);
  const ranged = build({ filters: { ...initialFilters(), from: 1010, to: 1020 } });
  assert.ok(ranged.summary.filteredOut > 0, 'a date range excludes legs');
  assert.ok(ranged.allLegs.length - ranged.summary.filteredOut < population().length);
});

test('playback reconstructs only the legs that had settled', () => {
  const model = build();
  assert.ok(model.stops.length > 1);
  const end = playbackAt(model.view.edges, model.stops[model.stops.length - 1], { wallet: WALLET });
  assert.equal(end.count, model.legs.length - model.view.represented.internalLegs);
  const start = playbackAt(model.view.edges, model.stops[0], { wallet: WALLET });
  assert.ok(start.count < end.count);
});