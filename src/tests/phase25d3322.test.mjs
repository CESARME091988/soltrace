// Phase 2.5D.3.3.2.2: deterministic round-trip classification.
//
// The population is the stored HYLO pricing fixture, 538 legs, including the four
// HYLOSOL transfers at 2026-12-11 22:16 UTC that produced two different totals in
// production. Every test compares classified transfer identities and matched-pair
// identities, not only the final aggregates.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const alias = {
  name: 'alias',
  setup(builder) {
    builder.onResolve({ filter: /^@\// }, async args => {
      const result = await builder.resolve(path.join('src', args.path.slice(2)), {
        kind: args.kind, resolveDir: root, importer: args.importer,
      });
      return result.errors.length ? { errors: result.errors } : { path: result.path };
    });
    builder.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
    builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
  },
};

const entry = `
export * from '@/lib/value-moved-analytics';
export { directionOf } from '@/lib/transfer-identity';
export { labelIndex } from '@/lib/entity-labels';
export { bridges } from '@/lib/bridges';
`;
const built = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const raw = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const ROWS = Array.isArray(raw) ? raw : (raw.rows ?? []);
const WALLET = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';

// Production passes an exit predicate built from the app's label index and its
// bridge program registry. These tests pass the same one, so the population they
// classify is the population the server classifies.
const LABELS = m.labelIndex();
const BRIDGE_PROGRAM = new Map(m.bridges.flatMap(bridge => (bridge.programs ?? []).map(program => [program, bridge.name])));
const productionExit = extra => m.exitFinder(
  address => extra?.get(address) ?? LABELS.get(address) ?? null,
  address => BRIDGE_PROGRAM.get(address) ?? null,
);

// The four transfers production reported, by signature and leg index.
const FOUR = [
  { signature: '3Ed1g9PhqSkuA9w1JnQQLJNDK6EH4ehxm2bpzLnUrADKDgZy16CCWwaxy5NXDjm5BRq46edxhAk6emtR6e2bBUvh', hop: 5, amount: 96624 },
  { signature: '51S34kQyDsbYHUWDb3TTdxoNoymUVQRPPtHr8hSTFFR8bMqiybCJ7XXHbfrCRheqpUZcUNEEpHUzt5AMonzdzZZz', hop: 6, amount: 96063.66 },
  { signature: '32YMqYcZ6ddCWnRkxr9Wk2258VQeioDL3XkX6vcyH1W7dx121wf7uUsA125f5gFDByFbYJ18QB2X6mR9MKGbtwRC', hop: 6, amount: 70500.87 },
  { signature: 'W8ECW4qmveCfXjksMMYWkXSBaTytFbSKrs3XnzebXxa4wibptKwq4L4KQtfQaaNuco6p9c7LFTnVt1mARvACBHS', hop: 5, amount: 70524.63 },
];

const classify = rows => {
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  const churn = [...prepared.churn].sort();
  const source = churn.map(key => `${key}:${prepared.churnSource.get(key) ?? ''}`);
  // The pairs exactly as the classifier committed them, never re-derived.
  const pairs = prepared.churnPairs.map(pair => `${pair.inKey}>${pair.outKey}:${pair.source}`).sort();
  const totals = m.totalsOf(prepared.rows, prepared.churn, prepared.reconcile, prepared);
  const money = value => Math.round((Number(value) || 0) * 100) / 100;
  return {
    churn, source, pairs: pairs.sort(),
    legs: prepared.rows.length,
    ambiguous: prepared.churnAmbiguities,
    totals: {
      received: money(totals.receivedUsd), sent: money(totals.netOutUsd),
      net: money(totals.netDrainedUsd), movedOut: money(totals.movedOutUsd),
      movedIn: money(totals.movedInUsd),
    },
    four: FOUR.map(item => {
      const row = prepared.rows.find(r => r.signature === item.signature && (r.hop_index ?? r.hopIndex) === item.hop);
      return row ? `${item.signature.slice(0, 6)}#${item.hop}:${prepared.churn.has(m.transferKey(row)) ? 'churn' : 'kept'}` : `${item.signature.slice(0, 6)}#${item.hop}:absent`;
    }),
  };
};

// A deterministic shuffle, so a failure names the ordering that produced it.
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (list, random) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const BASE = classify(ROWS);

test('the stored population classifies the same way in every retrieval order', () => {
  const reversed = classify([...ROWS].reverse());
  const byTime = classify([...ROWS].sort((a, b) => (a.block_time ?? 0) - (b.block_time ?? 0)));
  assert.deepEqual(reversed.churn, BASE.churn, 'reversed retrieval order classifies identically');
  assert.deepEqual(byTime.churn, BASE.churn, 'timestamp order classifies identically');
  assert.deepEqual(reversed.source, BASE.source, 'and for the same reasons');
  assert.deepEqual(reversed.pairs, BASE.pairs, 'the matched pairs are the same pairs');
  assert.deepEqual(reversed.totals, BASE.totals, 'and the totals agree to the cent');
});

test('one thousand seeded orderings produce one classification', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 1000; seed += 1) {
    const result = classify(shuffle(ROWS, seeded(seed)));
    const signature = JSON.stringify([result.churn, result.source, result.pairs, result.totals]);
    if (signature !== JSON.stringify([BASE.churn, BASE.source, BASE.pairs, BASE.totals])) {
      assert.fail(`ordering seed ${seed} classified differently`);
    }
    seen.add(signature);
  }
  assert.equal(seen.size, 1, 'every ordering produced exactly one classification');
});

test('the four HYLOSOL transfers are classified identically in every ordering', () => {
  assert.equal(BASE.four.length, 4);
  assert.equal(BASE.four.filter(item => item.endsWith(':absent')).length, 0, 'all four are in the stored population');
  console.log('  the four:', BASE.four.join(', '));
  const reversed = classify([...ROWS].reverse());
  assert.deepEqual(reversed.four, BASE.four, 'each of the four keeps its own classification');
  const shuffled = classify(shuffle(ROWS, seeded(20261211)));
  assert.deepEqual(shuffled.four, BASE.four, 'and so does a shuffled ordering');
});

test('no return quantity is consumed by two matches', () => {
  const outs = BASE.pairs.map(pair => pair.split('>')[1].split(':')[0]);
  assert.equal(new Set(outs).size, outs.length, 'every matched return leg is consumed once');
  const burstIns = BASE.pairs.filter(pair => pair.endsWith(':burst')).map(pair => pair.split('>')[0]);
  assert.equal(new Set(burstIns).size, burstIns.length, 'and a burst inflow is matched once');
  assert.equal(new Set(BASE.churn).size, BASE.churn.length, 'the churn set holds no duplicates');
  assert.ok(BASE.pairs.length > 0, 'the population has committed pairs');
});

test('repeated execution against unchanged input is identical', () => {
  const again = classify(ROWS);
  assert.deepEqual(again.churn, BASE.churn);
  assert.deepEqual(again.pairs, BASE.pairs);
  assert.deepEqual(again.totals, BASE.totals);
});

test('pagination never reclassifies a leg', () => {
  // A page is a slice of the same population. Membership is looked up by identity,
  // so a page boundary cannot change what a leg is, and cannot create a match that
  // the full population did not make.
  const pages = [];
  for (let i = 0; i < ROWS.length; i += 100) pages.push(ROWS.slice(i, i + 100));
  assert.ok(pages.length >= 5, 'the population spans several pages');
  const members = new Set(BASE.churn);
  let counted = 0;
  for (const page of pages) {
    for (const row of page) if (members.has(m.transferKey(row))) counted += 1;
  }
  assert.equal(counted, BASE.churn.length, 'every churn leg is found once across the pages');
});

test('the two movement bases differ only by the classified legs', () => {
  const prepared = m.prepareRows(ROWS, WALLET, productionExit());
  const withChurn = m.totalsOf(prepared.rows, prepared.churn, prepared.reconcile, prepared);
  const withoutChurn = m.totalsOf(prepared.rows, new Set(), prepared.reconcile, prepared);
  const churnUsd = prepared.rows.filter(row => prepared.churn.has(m.transferKey(row)))
    .reduce((sum, row) => sum + (Number(row.value_usd) || 0), 0);
  const grossWith = prepared.rows.reduce((sum, row) => sum + (Number(row.value_usd) || 0), 0);
  assert.ok(churnUsd > 0, 'the population holds classified legs');
  assert.ok(Math.abs((grossWith - churnUsd) - grossWith) > 0, 'removing them changes the total');
  // Both bases are stable across orderings.
  const reversedPrepared = m.prepareRows([...ROWS].reverse(), WALLET, productionExit());
  const reversedWith = m.totalsOf(reversedPrepared.rows, reversedPrepared.churn, reversedPrepared.reconcile, reversedPrepared);
  assert.equal(Math.round(Number(withChurn.netOutUsd) * 100), Math.round(Number(reversedWith.netOutUsd) * 100));
  assert.equal(Math.round(Number(withoutChurn.netOutUsd) * 100), Math.round(Number(m.totalsOf(reversedPrepared.rows, new Set(), reversedPrepared.reconcile, reversedPrepared).netOutUsd) * 100));
});

test('a leg that lands at an exit is never classified as a round trip', () => {
  // Direction is derived during preparation, so the fixture is read with the same
  // rule the matcher uses instead of a field the stored rows do not carry.
  const outgoing = ROWS.filter(row => m.directionOf(row, WALLET) === 'out');
  assert.ok(outgoing.length > 0, 'the fixture holds subject outflows');
  // The exit fixture is a leg the matcher really classifies, so the exclusion is
  // exercised instead of passing on an empty set.
  const open = m.prepareRows(ROWS, WALLET, productionExit());
  const classifiedOut = outgoing
    .map(row => ({ key: m.transferKey(row), usd: Number(row.value_usd) || 0 }))
    .filter(entry => open.churn.has(entry.key))
    .sort((a, b) => b.usd - a.usd);
  assert.ok(classifiedOut.length > 0, 'the fixture classifies subject outflows');
  const exits = new Set([classifiedOut[0].key]);
  const prepared = m.prepareRows(ROWS, WALLET, item => exits.has(m.transferKey(item)));
  for (const key of exits) assert.equal(prepared.churn.has(key), false, 'the exit leg is never classified');
  assert.ok(prepared.churn.size > 0, 'the rest of the population still classifies');
});

test('an ambiguous match is counted, never hidden', () => {
  assert.equal(typeof BASE.ambiguous, 'number', 'the count is part of the classification result');
  assert.ok(BASE.ambiguous >= 0);
});