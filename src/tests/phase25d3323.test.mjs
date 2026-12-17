// Phase 2.5D.3.3.2.3: round-trip allocation, quantity conservation and exits.
//
// Every test here runs the production reconciliation and the production exit
// predicate: reconcileRows (inside prepareRows), reconcileBridges for bridge
// classification, labelIndex for the label set, and exitFinder for the predicate.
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
export { transferLocator, directionOf } from '@/lib/transfer-identity';
export { labelIndex } from '@/lib/entity-labels';
export { bridges } from '@/lib/bridges';
export { reconcileBridges, rowAssetKey } from '@/lib/bridge-reconciliation';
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
const WSOL = 'So11111111111111111111111111111111111111112';

// The exit predicate exactly as production builds it: the app's own label index
// and the app's own bridge program registry.
const LABELS = m.labelIndex();
const BRIDGE_PROGRAM = new Map(m.bridges.flatMap(bridge => (bridge.programs ?? []).map(program => [program, bridge.name])));
const productionExit = extra => m.exitFinder(
  address => extra?.get(address) ?? LABELS.get(address) ?? null,
  address => BRIDGE_PROGRAM.get(address) ?? null,
);

let seq = 0;
const row = ({
  signature, index = 0, mint = WSOL, symbol = 'SOL', amount, from, to, time = 1000, usd = amount,
}) => ({
  signature: signature ?? `synthetic-${seq += 1}`,
  hop_index: index,
  mint,
  symbol,
  amount,
  from_address: from,
  to_address: to,
  block_time: time,
  value_usd: usd,
  price_usd: 1,
  confidence: 'exact',
  source: 'coin_history',
});

const keysOf = prepared => [...prepared.churn].sort();
const pairsOf = prepared => prepared.churnPairs.map(pair => `${pair.inKey}>${pair.outKey}:${pair.source}`).sort();
const keyOf = (prepared, signature, hop) => {
  const found = prepared.rows.find(item => item.signature === signature && item.hop_index === hop);
  return found ? m.transferKey(found) : null;
};
const classified = (prepared, signature, hop) => {
  const key = keyOf(prepared, signature, hop);
  return key ? prepared.churn.has(key) : false;
};

test('one incoming quantity cannot satisfy two full outgoing groups', () => {
  // The 32YMqY shape: one inflow from the lender, the same quantity paid to a
  // third party, and the same quantity plus a fee repaid to the lender.
  const rows = [
    row({ signature: 'loan', index: 0, amount: 100, from: 'LENDER', to: WALLET, time: 100 }),
    row({ signature: 'loan', index: 1, amount: 100, from: WALLET, to: 'PAYEE', time: 100 }),
    row({ signature: 'loan', index: 2, amount: 100, from: WALLET, to: 'LENDER', time: 100 }),
    row({ signature: 'loan', index: 3, amount: 0.1, from: WALLET, to: 'LENDER', time: 100 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'loan', 0), true, 'the borrowed quantity is the round trip');
  assert.equal(classified(prepared, 'loan', 2), true, 'the repayment to the lender is the return');
  assert.equal(classified(prepared, 'loan', 3), true, 'and its fee is part of that repayment');
  assert.equal(classified(prepared, 'loan', 1), false, 'the payment to a third party is not a second return');
  // The inflow is committed once, to the lender's group only.
  const committed = prepared.churnPairs.filter(pair => pair.inKey === keyOf(prepared, 'loan', 0));
  assert.equal(committed.length, 2, 'the inflow is allocated to the two repayment legs');
  assert.equal(committed.every(pair => pair.outKey !== keyOf(prepared, 'loan', 1)), true);
});

test('a repayment split over several transfers is one return', () => {
  const rows = [
    row({ signature: 'split', index: 0, amount: 100, from: 'LENDER', to: WALLET, time: 100 }),
    row({ signature: 'split', index: 1, amount: 60, from: WALLET, to: 'LENDER', time: 100 }),
    row({ signature: 'split', index: 2, amount: 40, from: WALLET, to: 'LENDER', time: 100 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'split', 0), true);
  assert.equal(classified(prepared, 'split', 1), true, 'the first half of the repayment');
  assert.equal(classified(prepared, 'split', 2), true, 'the second half of the repayment');
  assert.equal(prepared.churnPairs.length, 2, 'one inflow committed to two repayment legs');
});

test('competing inflows are allocated once each', () => {
  const rows = [
    row({ signature: 'race', index: 0, amount: 100, from: 'A', to: WALLET, time: 100 }),
    row({ signature: 'race', index: 1, amount: 100, from: 'B', to: WALLET, time: 100 }),
    row({ signature: 'race', index: 2, amount: 100, from: WALLET, to: 'A', time: 100 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'race', 0), true, 'the inflow from the party repaid is the return');
  assert.equal(classified(prepared, 'race', 1), false, 'the other inflow is a separate receipt');
  assert.equal(prepared.churnPairs.length, 1, 'one quantity, one allocation');
});

test('equal quantities and equal timestamps resolve identically in any order', () => {
  const rows = [
    row({ signature: 'tie', index: 0, amount: 100, from: 'A', to: WALLET, time: 500 }),
    row({ signature: 'tie', index: 1, amount: 100, from: 'B', to: WALLET, time: 500 }),
    row({ signature: 'tie', index: 2, amount: 100, from: WALLET, to: 'A', time: 500 }),
    row({ signature: 'tie', index: 3, amount: 100, from: WALLET, to: 'B', time: 500 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'tie', 0), true, 'A received and A repaid');
  assert.equal(classified(prepared, 'tie', 2), true);
  assert.equal(classified(prepared, 'tie', 1), true, 'B received and B repaid');
  assert.equal(classified(prepared, 'tie', 3), true);
  assert.equal(prepared.churnPairs.length, 2, 'one return leg per counterparty');
  const reversed = m.prepareRows([...rows].reverse(), WALLET, productionExit());
  assert.deepEqual(pairsOf(reversed), pairsOf(prepared));
});

test('the return is the party the funds went to, not the closest number', () => {
  // A same-counterparty return that is numerically further still wins over a
  // different counterparty that happens to be closer in size.
  const rows = [
    row({ signature: 'evid', index: 0, amount: 100, from: 'POOL', to: WALLET, time: 200 }),
    row({ signature: 'evid', index: 1, amount: 100.9, from: WALLET, to: 'POOL', time: 200 }),
    row({ signature: 'evid', index: 2, amount: 100.2, from: WALLET, to: 'STRANGER', time: 200 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'evid', 1), true, 'the return to the party that sent the funds');
  assert.equal(classified(prepared, 'evid', 2), false, 'a closer number from someone else is not the return');
  assert.equal(prepared.churnPairs.length, 1);
});

test('no allocated quantity is reused', () => {
  const prepared = m.prepareRows(ROWS, WALLET, productionExit());
  const inflowUse = new Map();
  const outflowUse = new Map();
  for (const pair of prepared.churnPairs) {
    inflowUse.set(pair.inKey, (inflowUse.get(pair.inKey) ?? 0) + 1);
    outflowUse.set(pair.outKey, (outflowUse.get(pair.outKey) ?? 0) + 1);
  }
  // A transaction allocation may commit one inflow to several legs of ONE
  // counterparty group; a burst allocation is one inflow to one outflow.
  for (const [key, count] of inflowUse) {
    if (prepared.churnSource.get(key) === 'burst') assert.equal(count, 1, 'a burst inflow is matched once');
  }
  assert.equal([...outflowUse.values()].every(count => count === 1), true, 'every return leg is consumed once');
  assert.equal(new Set(prepared.churn).size, prepared.churn.size, 'no leg is classified twice');
});

test('wrapped and native SOL are one token', () => {
  const rows = [
    row({ signature: 'wrap', index: 0, amount: 50, mint: WSOL, symbol: 'SOL', from: 'ROUTER', to: WALLET, time: 300 }),
    row({ signature: 'wrap', index: 1, amount: 50, mint: 'SOL', symbol: 'SOL', from: WALLET, to: 'ROUTER', time: 240 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'wrap', 0), true, 'a wrapped inflow matches a native outflow');
  assert.equal(classified(prepared, 'wrap', 1), true);
});

test('a swap output of the same token is the funding transfer return', () => {
  // SOL out to a router, SOL back from that router: one round trip.
  // A different token coming back is a conversion, never a return.
  const rows = [
    row({ signature: 'fund', index: 0, amount: 1500, from: WALLET, to: 'ROUTER', time: 100 }),
    row({ signature: 'settle', index: 0, amount: 1498.44, from: 'ROUTER', to: WALLET, time: 154 }),
    row({ signature: 'fund', index: 1, amount: 780, from: WALLET, to: 'POOL', time: 100 }),
    row({ signature: 'fund', index: 2, amount: 44488, mint: 'USDC', symbol: 'USDC', from: 'POOL', to: WALLET, time: 100, usd: 44477 }),
  ];
  const prepared = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(prepared, 'fund', 0), true, 'the funding transfer is returned by its own output');
  assert.equal(classified(prepared, 'settle', 0), true);
  assert.equal(classified(prepared, 'fund', 2), false, 'a different token is not a round trip');
  assert.equal(classified(prepared, 'fund', 1), false, 'the swap funding leg stays a movement');
});

test('a bridge deposit is an exit by label and by hop evidence', () => {
  const bridgeRows = [
    row({ signature: 'dep', index: 0, amount: 100, from: WALLET, to: 'BRIDGE_PROGRAM_ADDRESS', time: 400 }),
    row({ signature: 'dep', index: 1, amount: 100, from: 'SOMEWHERE', to: WALLET, time: 430 }),
  ];
  // Without a label the deposit is matched to the receipt it funded.
  const open = m.prepareRows(bridgeRows, WALLET, productionExit());
  assert.equal(classified(open, 'dep', 0), true, 'an unlabeled deposit would be matched');
  assert.equal(classified(open, 'dep', 1), true);

  const labelOnly = m.prepareRows(bridgeRows, WALLET, productionExit(new Map([
    ['BRIDGE_PROGRAM_ADDRESS', { address: 'BRIDGE_PROGRAM_ADDRESS', entity: 'Bridge', category: 'bridge', source: 'test', chain: 'solana' }],
  ])));
  assert.equal(classified(labelOnly, 'dep', 0), false, 'a bridge label keeps the deposit out of churn');
  assert.equal(classified(labelOnly, 'dep', 1), false, 'and its receipt is not a return of it');

  // The same leg recognised from the bridge request itself, with no label at all.
  const hop = {
    signature: 'dep',
    transferIndex: 0,
    bridgeId: 'wormhole',
    direction: 'out',
    assetKey: m.rowAssetKey(bridgeRows[0]),
  };
  const bridge = m.reconcileBridges({ hops: [hop], rows: bridgeRows, wallet: WALLET });
  assert.equal(bridge.byLocator.size, 1, 'the bridge classification located the deposit leg');
  const byHop = m.prepareRows(bridgeRows, WALLET, m.exitFinder(() => null, null, bridge.byLocator));
  assert.equal(classified(byHop, 'dep', 0), false, 'transaction evidence alone excludes the deposit');
  assert.equal(classified(byHop, 'dep', 1), false, 'and the receipt is not a return of it');
});

test('a verified refund is an exit, an unverified one is matched', () => {
  const rows = [
    row({ signature: 'dep2', index: 0, amount: 100, from: WALLET, to: 'PROVIDER', time: 700 }),
    row({ signature: 'back', index: 0, amount: 100, from: 'PROVIDER', to: WALLET, time: 740 }),
  ];
  const verified = new Set([m.transferLocator(rows[1])]);
  const withRefund = m.prepareRows(rows, WALLET, m.exitFinder(() => null, null, null, verified));
  assert.equal(classified(withRefund, 'back', 0), false,
    'a verified refund is held out of matching, like an exit');
  assert.equal(classified(withRefund, 'dep2', 0), false, 'and its deposit is not a round trip');
  const unverified = m.prepareRows(rows, WALLET, productionExit());
  assert.equal(classified(unverified, 'dep2', 0), true, 'an unverified return is matched on its evidence');
  assert.equal(classified(unverified, 'back', 0), true);
});

test('the production predicate classifies the stored population', () => {
  const plain = m.prepareRows(ROWS, WALLET);
  const production = m.prepareRows(ROWS, WALLET, productionExit());
  assert.deepEqual(keysOf(production), keysOf(plain), 'no fixture counterparty carries an exit label');
  assert.deepEqual(pairsOf(production), pairsOf(plain));

  // The committed allocation, leg by leg.
  assert.equal(classified(production, '32YMqYcZ6ddCWnRkxr9Wk2258VQeioDL3XkX6vcyH1W7dx121wf7uUsA125f5gFDByFbYJ18QB2X6mR9MKGbtwRC', 18), true,
    'the repayment to the lender is the round trip');
  assert.equal(classified(production, '32YMqYcZ6ddCWnRkxr9Wk2258VQeioDL3XkX6vcyH1W7dx121wf7uUsA125f5gFDByFbYJ18QB2X6mR9MKGbtwRC', 1), false,
    'the same quantity paid to a third party is a movement');
  assert.equal(classified(production, '3fPyc3RtCmueCt8RgS51FApvRUf7aHf4y7aksKT1Wwq2feaknuy7GwR5r2uq4LNDvc4FDxTTti5Qnj4MoDBCNzfo', 12), false,
    'an independent receipt from a different counterparty stays a receipt');
  assert.equal(classified(production, '3fPyc3RtCmueCt8RgS51FApvRUf7aHf4y7aksKT1Wwq2feaknuy7GwR5r2uq4LNDvc4FDxTTti5Qnj4MoDBCNzfo', 2), true,
    'the swap output from the router is the funding transfer return');
  assert.equal(classified(production, 'oEwtveApNqrELobaUP3sJ2aJmdppZRqtsbTKPtDKQVcdAQPiQVCdHrzgyBM3B3m3TDhsoHxrgzamUwNrJC1YUD7', 0), true);

  // The predicate does not protect that funding transfer, because the router it
  // paid carries no bridge or exchange label. When the same address is labeled as
  // a bridge, the predicate holds the leg out of the population entirely.
  const labeled = m.prepareRows(ROWS, WALLET, productionExit(new Map([
    ['3KBG9RcrnMJ1V21LoykP7Nd7JKMfk5pf8u7XG5jCY1rf', {
      address: '3KBG9RcrnMJ1V21LoykP7Nd7JKMfk5pf8u7XG5jCY1rf', entity: 'Router', category: 'bridge', source: 'test', chain: 'solana',
    }],
  ])));
  assert.equal(classified(labeled, 'oEwtveApNqrELobaUP3sJ2aJmdppZRqtsbTKPtDKQVcdAQPiQVCdHrzgyBM3B3m3TDhsoHxrgzamUwNrJC1YUD7', 0), false,
    'a bridge label keeps the funding transfer out of churn');
  assert.equal(classified(labeled, '3fPyc3RtCmueCt8RgS51FApvRUf7aHf4y7aksKT1Wwq2feaknuy7GwR5r2uq4LNDvc4FDxTTti5Qnj4MoDBCNzfo', 2), false,
    'and its swap output is no longer a return of it');
  assert.equal(classified(labeled, '3fPyc3RtCmueCt8RgS51FApvRUf7aHf4y7aksKT1Wwq2feaknuy7GwR5r2uq4LNDvc4FDxTTti5Qnj4MoDBCNzfo', 12), false,
    'and the independent receipt stays a receipt');
});

test('one thousand seeded orderings classify the population identically', () => {
  const base = m.prepareRows(ROWS, WALLET, productionExit());
  const signatureOf = prepared => JSON.stringify([keysOf(prepared), pairsOf(prepared), prepared.churnAmbiguities]);
  const expected = signatureOf(base);
  const seen = new Set();
  let state = 20261211;
  const random = () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let seed = 1; seed <= 1000; seed += 1) {
    const copy = [...ROWS];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const result = m.prepareRows(copy, WALLET, productionExit());
    const value = signatureOf(result);
    if (value !== expected) assert.fail(`ordering seed ${seed} classified differently`);
    seen.add(value);
  }
  assert.equal(seen.size, 1, 'every ordering produced one classification');
  assert.equal(base.churnAmbiguities, 0, 'and no committed match is ambiguous');
});