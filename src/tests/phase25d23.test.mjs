// Checkpoint 2.5D.2.3 — bridge evidence integrity and refund allocation.
//
// Every check calls the production functions in src/lib/bridge-reconciliation.js
// with controlled evidence. No assertion here inspects source text: each one
// asserts a computed classification, quantity or allocation.
// Run with: node --test src/tests/phase25d23.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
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
  },
};

const bundled = await build({
  stdin: { contents: `export * from '@/lib/bridge-reconciliation';`, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const { reconcileBridges, hopLegs, settlementOf, depositCandidates } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const VAULT = 'VaultAccount1111111111111111111111111111111';
const ROUTER = 'RouterAccount111111111111111111111111111111';
const OTHER = 'OtherAccount1111111111111111111111111111111';
const PYUSD = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo';

const T0 = 1_800_000_000;

const row = ({ sig, i = 0, from = SUBJECT, to = VAULT, mint = 'SOL', symbol = 'SOL', amount, units, value, time = T0, direction = 'out', confidence = 'exact', orderId = '' }) => ({
  signature: sig,
  hop_index: i,
  from_address: from,
  to_address: to,
  mint,
  symbol,
  amount,
  units: units ?? String(Math.round(amount * 1e9)),
  value_usd: value ?? amount,
  confidence,
  block_time: time,
  direction,
  orderId,
});

const hop = ({ sig, i = 0, order = '', direction = 'out', assetKey = 'SOL', units, decimals = 9, legIndices = [0], time = T0, enrichment = 'pending', ...rest }) => ({
  signature: sig,
  transferIndex: i,
  legIndices,
  bridgeId: 'relay',
  bridgeName: 'Relay',
  bridgeOrderId: order,
  direction,
  assetKey,
  units: String(units ?? 0),
  decimals,
  time,
  directionEvidence: 'the subject lost the asset in a transaction that invoked the bridge program',
  enrichment,
  ...rest,
});

const requestById = (recon, id) => recon.requests.find(request => request.id.includes(id));
const totalRefunded = recon => recon.requests.reduce((sum, request) => sum + request.refundedQuantity, 0);

await test('two deposits sharing one refund allocate it once', () => {
  const hops = [hop({ sig: 'A', order: '1', units: 100 }), hop({ sig: 'B', order: '2', units: 100 })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    row({ sig: 'R', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 10, direction: 'in', orderId: '1' }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.metrics.uniqueRequests, 2);
  assert.equal(totalRefunded(recon), 100, 'the refund is consumed once');
  assert.equal(requestById(recon, 'A').refundedQuantity, 100);
  assert.equal(requestById(recon, 'B').refundedQuantity, 0);
  assert.equal(requestById(recon, 'B').state, 'pending');
});

await test('a conflicting order id blocks the address fallback', () => {
  const hops = [hop({ sig: 'A', order: '2', units: 100 })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'R', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 10, direction: 'in', orderId: '1' }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.requests[0].refundedQuantity, 0, 'a different provider order is not this request');
  assert.equal(recon.requests[0].state, 'pending');
});

await test('multiple legitimate partial refunds accumulate', () => {
  const hops = [hop({ sig: 'A', order: '1', units: 100 })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'R1', from: VAULT, to: SUBJECT, amount: 40, value: 40, time: T0 + 10, direction: 'in', orderId: '1' }),
    row({ sig: 'R2', from: VAULT, to: SUBJECT, amount: 60, value: 60, time: T0 + 20, direction: 'in', orderId: '1' }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.requests[0].refundedQuantity, 100);
  assert.equal(recon.requests[0].netOutstandingQuantity, 0);
  assert.equal(recon.requests[0].state, 'refunded');
});

await test('one refund that could match two deposits stays unresolved', () => {
  const hops = [hop({ sig: 'A', units: 100 }), hop({ sig: 'B', units: 100 })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    row({ sig: 'R', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 10, direction: 'in' }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(totalRefunded(recon), 0, 'neither deposit is credited a refund that could belong to either');
  assert.equal(recon.metrics.ambiguousRefunds, 2);
});

await test('duplicate refund records are counted once', () => {
  const hops = [hop({ sig: 'A', order: '1', units: 100 })];
  const refund = row({ sig: 'R', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 10, direction: 'in', orderId: '1' });
  const recon = reconcileBridges({ hops, rows: [row({ sig: 'A', amount: 100, value: 100 }), refund, { ...refund }], wallet: SUBJECT });
  assert.equal(recon.requests[0].refundedQuantity, 100);
  assert.equal(recon.metrics.ledgerLegs, 1);
});

await test('refund arrival order does not change the allocation', () => {
  const hops = [hop({ sig: 'A', order: '1', units: 100 })];
  const legs = [
    row({ sig: 'R2', from: VAULT, to: SUBJECT, amount: 60, value: 60, time: T0 + 20, direction: 'in', orderId: '1' }),
    row({ sig: 'R1', from: VAULT, to: SUBJECT, amount: 40, value: 40, time: T0 + 10, direction: 'in', orderId: '1' }),
  ];
  const base = row({ sig: 'A', amount: 100, value: 100 });
  const forward = reconcileBridges({ hops, rows: [base, ...legs], wallet: SUBJECT });
  const reversed = reconcileBridges({ hops, rows: [base, ...[...legs].reverse()], wallet: SUBJECT });
  assert.equal(forward.requests[0].refundedQuantity, reversed.requests[0].refundedQuantity);
  assert.deepEqual(forward.requests[0].refundLegLocators.slice().sort(), reversed.requests[0].refundLegLocators.slice().sort());
});

await test('a likely destination is not a verified settlement', () => {
  const likely = settlementOf(hop({ sig: 'A', enrichment: 'likely', units: 100 }));
  assert.equal(likely.state, 'probable-settlement');
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100, enrichment: 'likely' })], rows: [row({ sig: 'A', amount: 100, value: 100 })], wallet: SUBJECT });
  assert.equal(recon.metrics.verifiedSettlements, 0);
  assert.equal(recon.metrics.settledUsd, 0);
  assert.equal(recon.metrics.probableSettlements, 1);
});

await test('a destination hash without success evidence is not a settlement', () => {
  const hashed = settlementOf(hop({ sig: 'A', units: 100, destTxHash: '0xabc', destChain: 'Ethereum', destAddress: '0xrecipient' }));
  assert.equal(hashed.state, 'probable-settlement');
  const verified = settlementOf(hop({ sig: 'A', units: 100, destTxHash: '0xabc', destChain: 'Ethereum', destAddress: '0xrecipient', status: 'success' }));
  assert.equal(verified.state, 'settled');
});

await test('two equal transfers to different recipients are not both assigned', () => {
  const rows = [
    row({ sig: 'A', i: 0, to: VAULT, amount: 100, value: 100 }),
    row({ sig: 'A', i: 1, to: OTHER, amount: 100, value: 100 }),
  ];
  const ambiguousHop = { ...hop({ sig: 'A', i: null, units: 100 }), legIndices: [] };
  assert.deepEqual(hopLegs(ambiguousHop, rows, SUBJECT), [], 'a numerical tie leaves the association unresolved');
  const indexed = hopLegs(hop({ sig: 'A', units: 100, legIndices: [0] }), rows, SUBJECT);
  assert.equal(indexed.length, 1);
  assert.equal(indexed[0].to_address, VAULT);
});

await test('a legitimate multi-leg deposit is one request', () => {
  const hops = [hop({ sig: 'A', units: 100, legIndices: [0, 1] })];
  const rows = [
    row({ sig: 'A', i: 0, amount: 60, value: 600 }),
    row({ sig: 'A', i: 1, amount: 40, value: 400 }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.metrics.uniqueRequests, 1);
  assert.equal(recon.metrics.transferLegs, 2);
  assert.equal(recon.requests[0].initiatedUsd, 1000);
});

await test('an identical duplicated hop is one request', () => {
  const single = hop({ sig: 'A', units: 100 });
  const recon = reconcileBridges({ hops: [single, { ...single }], rows: [row({ sig: 'A', amount: 100, value: 100 })], wallet: SUBJECT });
  assert.equal(recon.metrics.uniqueRequests, 1);
  assert.equal(recon.metrics.duplicateHops, 1);
});

await test('two distinct requests in one transaction stay two', () => {
  const hops = [hop({ sig: 'A', i: 0, order: '1', units: 60 }), hop({ sig: 'A', i: 1, order: '2', units: 40 })];
  const rows = [
    row({ sig: 'A', i: 0, amount: 60, value: 600 }),
    row({ sig: 'A', i: 1, amount: 40, value: 400 }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.metrics.uniqueRequests, 2);
});

await test('SOL funding with a PYUSD deposit reports PYUSD as the deposit', () => {
  const rows = [
    row({ sig: 'A', i: 0, to: VAULT, amount: 1500, value: 85331.17 }),
    row({ sig: 'A', i: 1, from: ROUTER, to: VAULT, mint: PYUSD, symbol: 'PYUSD', amount: 85528.008772, units: '85528008772', value: 85531.945775 }),
    row({ sig: 'R', i: 0, from: VAULT, to: SUBJECT, mint: PYUSD, symbol: 'PYUSD', amount: 85528.00874, units: '85528008740', value: 85531.945743, time: T0 + 1, direction: 'in', orderId: '1' }),
    row({ sig: 'S', i: 0, from: ROUTER, to: SUBJECT, amount: 1498.437772039, units: '1498437772039', value: 85242.303401, time: T0 + 54, direction: 'in' }),
  ];
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', order: '1', units: 1500 })], rows, wallet: SUBJECT });
  const request = recon.requests[0];
  assert.equal(request.deposit.assetKey, PYUSD);
  assert.equal(request.deposit.amount, 85528.008772);
  assert.equal(request.refundedQuantity, 85528.00874);
  assert.ok(Math.abs(request.netOutstandingQuantity - 0.000032) < 1e-9);
  assert.equal(request.state, 'refunded');
  assert.equal(request.funding.assetKey, 'SOL');
});

await test('a later SOL swap is never read as the refund', () => {
  const rows = [
    row({ sig: 'A', i: 0, to: VAULT, amount: 1500, value: 85331.17 }),
    row({ sig: 'A', i: 1, from: ROUTER, to: VAULT, mint: PYUSD, symbol: 'PYUSD', amount: 85528.008772, units: '85528008772', value: 85531.945775 }),
    row({ sig: 'R', i: 0, from: VAULT, to: SUBJECT, mint: PYUSD, symbol: 'PYUSD', amount: 85528.00874, units: '85528008740', value: 85531.945743, time: T0 + 1, direction: 'in', orderId: '1' }),
    row({ sig: 'S', i: 0, from: ROUTER, to: SUBJECT, amount: 1498.437772039, units: '1498437772039', value: 85242.303401, time: T0 + 54, direction: 'in' }),
  ];
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', order: '1', units: 1500 })], rows, wallet: SUBJECT });
  assert.ok(!recon.requests[0].refundLegLocators.some(locator => locator.includes('S:')), 'the swap output is not a refund');
  assert.equal(recon.requests[0].refundedUsd, 85531.945743);
});

await test('a refund is partial by quantity, not by historical USD', () => {
  const rows = [
    row({ sig: 'A', i: 0, from: ROUTER, to: VAULT, mint: PYUSD, symbol: 'PYUSD', amount: 100, units: '100000000', value: 100.01 }),
    row({ sig: 'R', i: 0, from: VAULT, to: SUBJECT, mint: PYUSD, symbol: 'PYUSD', amount: 99.9999, units: '99999900', value: 119.99, time: T0 + 1, direction: 'in', orderId: '1' }),
  ];
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', order: '1', units: 100, assetKey: PYUSD, decimals: 6 })], rows, wallet: SUBJECT });
  const request = recon.requests[0];
  assert.equal(request.state, 'partially-refunded', 'the quantity is short, so the deposit is not fully returned');
  assert.equal(request.netOutstandingQuantity, 0.0001);
});

await test('an unpriced bridge transfer is counted and never valued', () => {
  const rows = [row({ sig: 'A', amount: 100, value: 0, confidence: 'unpriced' })];
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows, wallet: SUBJECT });
  assert.equal(recon.metrics.uniqueRequests, 1);
  assert.equal(recon.requests[0].initiatedUsd, 0);
  assert.equal(recon.requests[0].deposit.amount, 100);
});

await test('an unestablished deposit asset leaves the request unresolved', () => {
  const rows = [
    row({ sig: 'A', i: 0, to: VAULT, amount: 100, value: 100 }),
    row({ sig: 'A', i: 1, from: ROUTER, to: OTHER, mint: PYUSD, symbol: 'PYUSD', amount: 50, units: '50000000', value: 50 }),
  ];
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows, wallet: SUBJECT });
  assert.equal(recon.requests[0].deposit, null);
  assert.equal(recon.requests[0].state, 'unresolved');
  assert.ok(recon.requests[0].unresolvedReason);
});

await test('100 randomized orderings produce identical results', () => {
  const hops = [
    hop({ sig: 'A', order: '1', units: 100 }),
    hop({ sig: 'B', order: '2', units: 100 }),
    hop({ sig: 'C', units: 50 }),
    hop({ sig: 'D', order: '4', units: 25 }),
  ];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    row({ sig: 'C', amount: 50, value: 50 }),
    row({ sig: 'D', amount: 25, value: 25 }),
    row({ sig: 'R1', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 5, direction: 'in', orderId: '1' }),
    row({ sig: 'R2', from: VAULT, to: SUBJECT, amount: 10, value: 10, time: T0 + 6, direction: 'in', orderId: '4' }),
    row({ sig: 'R3', from: VAULT, to: SUBJECT, amount: 15, value: 15, time: T0 + 7, direction: 'in', orderId: '4' }),
  ];
  const signature = recon => JSON.stringify({
    metrics: recon.metrics,
    requests: recon.requests.map(request => ({
      id: request.id,
      state: request.state,
      refunded: request.refundedQuantity,
      net: request.netOutstandingQuantity,
      legs: request.refundLegLocators.slice().sort(),
    })).sort((a, b) => a.id.localeCompare(b.id)),
  });
  const expected = signature(reconcileBridges({ hops, rows, wallet: SUBJECT }));
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const shuffle = list => {
    const copy = [...list];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const at = Math.floor(random() * (index + 1));
      [copy[index], copy[at]] = [copy[at], copy[index]];
    }
    return copy;
  };
  for (let run = 0; run < 100; run += 1) {
    const recon = reconcileBridges({ hops: shuffle(hops), rows: shuffle(rows), wallet: SUBJECT });
    assert.equal(signature(recon), expected, `ordering ${run + 1} changed the reconciliation`);
  }
});

await test('the allocation invariants hold on every request', () => {
  const hops = [
    hop({ sig: 'A', order: '1', units: 100 }),
    hop({ sig: 'B', order: '2', units: 100 }),
    hop({ sig: 'C', units: 50 }),
  ];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    row({ sig: 'C', amount: 50, value: 50 }),
    row({ sig: 'R1', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 5, direction: 'in', orderId: '1' }),
    row({ sig: 'R2', from: VAULT, to: SUBJECT, amount: 100, value: 100, time: T0 + 6, direction: 'in', orderId: '2' }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  for (const request of recon.requests) {
    assert.ok(request.refundedQuantity <= (request.deposit?.amount ?? 0) + 1e-9, 'a request cannot refund more than it deposited');
    assert.ok(request.refundedUsd <= request.initiatedUsd + 1e-6, 'a request cannot refund more USD than it initiated');
    assert.equal(request.settledUsd > 0 && request.refundedQuantity > 0, false, 'a refunded request settles nothing');
  }
  assert.ok(recon.metrics.refundedUsd <= recon.metrics.initiatedUsd + 1e-6);
  const evidence = rows.filter(item => item.direction === 'in' && item.orderId).reduce((sum, item) => sum + item.amount, 0);
  assert.ok(totalRefunded(recon) <= evidence + 1e-9, 'allocated refunds never exceed the confirmed refund evidence');
});

await test('deposit candidates are terminal legs, not every leg of the asset', () => {
  const rows = [
    row({ sig: 'A', i: 0, from: SUBJECT, to: ROUTER, amount: 100, value: 100 }),
    row({ sig: 'A', i: 1, from: ROUTER, to: VAULT, amount: 100, value: 100 }),
  ];
  const candidates = depositCandidates('A', rows);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].account, VAULT, 'the forwarding leg is the deposit, the router leg is not');
});