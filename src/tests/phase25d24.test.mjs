// Checkpoint 2.5D.2.4 — refund eligibility and exact allocation.
//
// Every check calls the production functions in src/lib/bridge-reconciliation.js
// and src/lib/value-moved-analytics.js with controlled evidence. No assertion
// inspects source text.
//
// The rule under test: an incoming transfer establishes a refund only through
// evidence that identifies the request. A similar quantity, the same token, a
// short interval, a shared deposit account on its own, or being the only eligible
// request is never provider confirmation. Only a verified refund reduces the
// confirmed outstanding figure.
// Run with: node --test src/tests/phase25d24.test.mjs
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
  stdin: {
    contents: `export * as bridge from '@/lib/bridge-reconciliation';\nexport * as analytics from '@/lib/value-moved-analytics';`,
    resolveDir: root,
    loader: 'js',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const { bridge, analytics } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);
const { reconcileBridges, formatUnitsExact } = bridge;

const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const VAULT = 'VaultAccount1111111111111111111111111111111';
const OTHER = 'OtherAccount1111111111111111111111111111111';
const THIRD = 'ThirdAccount1111111111111111111111111111111';
const PYUSD = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo';

const T0 = 1_800_000_000;

const row = ({
  sig, i = 0, from = SUBJECT, to = VAULT, mint = 'SOL', symbol = 'SOL', amount, units, value,
  time = T0, direction = 'out', confidence = 'exact', orderId = '', refund = false,
}) => ({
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
  refund,
});

const hop = ({
  sig, i = 0, order = '', direction = 'out', assetKey = 'SOL', units, decimals = 9,
  legIndices = [0], time = T0, enrichment = 'pending', ...rest
}) => ({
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

const only = recon => recon.requests[0];
const totalVerified = recon => recon.requests.reduce((sum, request) => sum + request.refundedQuantity, 0);

// A 100 SOL deposit to a vault, plus one incoming transfer the caller describes.
const depositOf100 = () => [row({ sig: 'A', amount: 100, value: 100 })];

function incoming(overrides = {}) {
  return row({
    sig: 'R', from: OTHER, to: SUBJECT, amount: 100, value: 100, direction: 'in', time: T0 + 25, ...overrides,
  });
}

// ── 02: the three reproduced failures ─────────────────────

await test('unrelated equal-sized incoming transfer is not a refund', () => {
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming()], wallet: SUBJECT });
  const request = only(recon);
  assert.equal(request.refundedQuantity, 0, 'no verified refund');
  assert.equal(request.netOutstandingUsd, 100, 'the whole deposit stays outstanding');
  assert.equal(recon.metrics.verifiedRefunds, 0);
  assert.equal(recon.metrics.outboundNetUsd, 100);
  // The quantity match is still disclosed, never presented as established.
  assert.equal(request.refundConfidence, 'possible');
  assert.equal(request.possibleRefundQuantity, 100);
});

await test('unrelated smaller incoming transfer is not a refund', () => {
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming({ amount: 20, value: 20 })], wallet: SUBJECT });
  const request = only(recon);
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  // Nothing identifies the request, so the transfer is not even a candidate.
  assert.equal(request.refundConfidence, 'none');
  assert.equal(recon.metrics.possibleRefundUsd, 0);
});

await test('unrelated dust transfer is not a refund', () => {
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming({ amount: 0.1, value: 0.1 })], wallet: SUBJECT });
  const request = only(recon);
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'none');
});

// ── 08: the required regression set ───────────────────────

await test('unrelated transfer in the same second is not a refund', () => {
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming({ time: T0 })], wallet: SUBJECT });
  assert.equal(only(recon).refundedQuantity, 0);
  assert.equal(only(recon).netOutstandingUsd, 100);
});

await test('unrelated transfer from another sender is not a refund', () => {
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming({ from: THIRD })], wallet: SUBJECT });
  assert.equal(only(recon).refundedQuantity, 0);
  assert.equal(only(recon).netOutstandingUsd, 100);
  assert.equal(only(recon).refundConfidence, 'possible');
});

await test('a shared deposit account alone does not confirm a refund', () => {
  // The vault returns a different amount: the account is shared, the request is
  // not identified and the quantity does not answer the deposit.
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming({ from: VAULT, amount: 40, value: 40 })], wallet: SUBJECT });
  const request = only(recon);
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'possible');
  assert.equal(request.possibleRefundQuantity, 40);
});

await test('quantity alone never confirms a refund', () => {
  const recon = reconcileBridges({ hops: [hop({ sig: 'A', units: 100 })], rows: [...depositOf100(), incoming({ from: OTHER, amount: 100 })], wallet: SUBJECT });
  assert.notEqual(only(recon).refundConfidence, 'verified');
  assert.notEqual(only(recon).refundConfidence, 'corroborated');
  assert.equal(only(recon).refundedQuantity, 0);
  assert.equal(recon.metrics.verifiedRefundUsd, 0);
});

await test('a provider refund record confirms a refund', () => {
  const recon = reconcileBridges({
    hops: [hop({ sig: 'A', order: '42', units: 100 })],
    rows: [...depositOf100(), incoming({ from: OTHER, amount: 100, orderId: '42' })],
    wallet: SUBJECT,
  });
  const request = only(recon);
  assert.equal(request.refundConfidence, 'verified');
  assert.equal(request.refundedQuantity, 100);
  assert.equal(request.netOutstandingUsd, 0);
  assert.equal(request.state, 'refunded');
  assert.equal(recon.metrics.verifiedRefunds, 1);
});

await test('a conflicting provider order identifier blocks association', () => {
  const recon = reconcileBridges({
    hops: [hop({ sig: 'A', order: '42', units: 100 })],
    rows: [...depositOf100(), incoming({ from: VAULT, amount: 100, orderId: '99' })],
    wallet: SUBJECT,
  });
  const request = only(recon);
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  // A contradiction is not a weak match: the transfer is rejected outright.
  assert.equal(request.refundConfidence, 'none');
  assert.equal(request.possibleRefundQuantity, 0);
});

await test('two requests sharing one vault allocate one refund once', () => {
  const hops = [hop({ sig: 'A', order: '1', units: 100 }), hop({ sig: 'B', order: '2', units: 100 })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    incoming({ from: VAULT, amount: 100, time: T0 + 30 }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(totalVerified(recon), 0, 'neither deposit is confirmed refunded');
  assert.equal(recon.metrics.ambiguousRefunds, 2);
  assert.equal(recon.metrics.outboundNetUsd, 200);
});

await test('a delayed provider-confirmed refund is still verified', () => {
  const recon = reconcileBridges({
    hops: [hop({ sig: 'A', order: '42', units: 100 })],
    rows: [...depositOf100(), incoming({ from: OTHER, amount: 100, orderId: '42', time: T0 + 86_400 })],
    wallet: SUBJECT,
  });
  const request = only(recon);
  assert.equal(request.refundConfidence, 'verified');
  assert.equal(request.netOutstandingUsd, 0);
});

await test('the PYUSD residual is exact integer arithmetic', () => {
  const deposit = row({
    sig: 'D', i: 11, from: OTHER, to: VAULT, mint: PYUSD, symbol: 'PYUSD',
    amount: 85528.008772, units: '85528008772', value: 85531.945775,
  });
  // The stored refund record carries five decimals while the mint has six; the
  // quantity is the same and the conversion is exact.
  const refund = row({
    sig: 'R', from: VAULT, to: SUBJECT, mint: PYUSD, symbol: 'PYUSD',
    amount: 85528.00874, units: '8552800874', value: 85531.945743,
    direction: 'in', time: T0 + 53, orderId: '42',
  });
  const recon = reconcileBridges({
    hops: [hop({ sig: 'D', i: 11, order: '42', assetKey: PYUSD, units: 85528008772, decimals: 6 })],
    rows: [deposit, refund],
    wallet: SUBJECT,
  });
  const request = only(recon);
  assert.equal(request.refundConfidence, 'verified');
  assert.equal(request.residualExact, '0.000032');
  assert.equal(request.netOutstandingQuantity, 0.000032);
  assert.equal(String(request.netOutstandingQuantity), '0.000032');
  assert.equal(formatUnitsExact(32n, 6), '0.000032');
});

await test('a verified refund is excluded from churn', () => {
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'R', from: OTHER, to: SUBJECT, amount: 100, value: 100, direction: 'in', time: T0 + 20, orderId: '42' }),
    // The same quantity leaves again a minute later: real movement, not a cycle.
    row({ sig: 'S', from: SUBJECT, to: THIRD, amount: 100, value: 100, time: T0 + 80 }),
  ];
  const hops = [hop({ sig: 'A', order: '42', units: 100 })];
  const withRefund = analytics.buildValueAnalytics({ rows, wallet: SUBJECT, hops });
  const withoutRefund = analytics.buildValueAnalytics({ rows: rows.filter(item => item.sig !== 'R'), wallet: SUBJECT, hops });
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.equal(recon.refundLocators.size, 1);
  const exit = analytics.exitFinder(() => null, () => null, recon.byLocator, recon.refundLocators);
  assert.equal(exit(rows[1]), true, 'a verified refund is never churn');
  assert.equal(exit(rows[2]), false, 'an ordinary outgoing transfer is not excluded');
  assert.equal(withRefund.totals.churnCount, withoutRefund.totals.churnCount);
  assert.equal(withRefund.totals.churnUsd, withoutRefund.totals.churnUsd);
});

await test('ambiguous candidates are disclosed and not counted', () => {
  const hops = [hop({ sig: 'A', order: '1', units: 100 }), hop({ sig: 'B', order: '2', units: 100 })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    incoming({ from: VAULT, amount: 100, time: T0 + 30 }),
  ];
  const recon = reconcileBridges({ hops, rows, wallet: SUBJECT });
  assert.ok(recon.metrics.ambiguousRefunds > 0);
  for (const request of recon.requests) {
    assert.equal(request.refundAllocation, 'ambiguous');
    assert.equal(request.refundedQuantity, 0);
    assert.ok(request.ambiguousRefundLocators.length > 0);
  }
  assert.equal(recon.metrics.refundedUsd, 0);
  assert.ok(recon.metrics.ambiguousRefundUsd > 0, 'the disputed value is stated, not dropped');
});

await test('reversed and randomized orderings agree', () => {
  const hops = [
    hop({ sig: 'A', order: '1', units: 100 }),
    hop({ sig: 'B', order: '2', units: 60 }),
    hop({ sig: 'C', order: '3', units: 40 }),
  ];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 60, value: 60 }),
    row({ sig: 'C', amount: 40, value: 40 }),
    incoming({ sig: 'R1', from: OTHER, amount: 100, orderId: '1', time: T0 + 20 }),
    incoming({ sig: 'R2', from: VAULT, amount: 60, time: T0 + 30 }),
    incoming({ sig: 'R3', from: OTHER, amount: 40, time: T0 + 40 }),
    incoming({ sig: 'R4', from: THIRD, amount: 12, time: T0 + 50 }),
  ];
  const signature = recon => recon.requests
    .map(request => [request.id, request.refundConfidence, request.refundedQuantity,
      request.corroboratedRefundQuantity, request.possibleRefundQuantity, request.netOutstandingQuantity].join('|'))
    .sort()
    .join(';');
  const expected = signature(reconcileBridges({ hops, rows, wallet: SUBJECT }));
  assert.equal(signature(reconcileBridges({ hops: [...hops].reverse(), rows: [...rows].reverse(), wallet: SUBJECT })), expected);
  let seed = 7;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const shuffle = list => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  for (let run = 0; run < 100; run += 1) {
    const recon = reconcileBridges({ hops: shuffle(hops), rows: shuffle(rows), wallet: SUBJECT });
    assert.equal(signature(recon), expected, `ordering ${run} must not change the allocation`);
  }
});

await test('unrelated transfers never alter confirmed refund totals', () => {
  const hops = [hop({ sig: 'A', order: '42', units: 100 })];
  const base = [...depositOf100(), incoming({ from: OTHER, amount: 100, orderId: '42' })];
  const reference = reconcileBridges({ hops, rows: base, wallet: SUBJECT });
  const confirmed = request => [request.refundedQuantity, request.refundedUsd, request.netOutstandingUsd, request.netOutstandingQuantity].join('|');
  const expected = confirmed(only(reference));
  assert.equal(reference.metrics.verifiedRefundUsd, 100);
  let seed = 11;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let run = 0; run < 100; run += 1) {
    const noise = Array.from({ length: 1 + Math.floor(next() * 6) }, (_, index) => incoming({
      sig: `N${run}_${index}`,
      from: [OTHER, THIRD, VAULT][Math.floor(next() * 3)],
      amount: Math.round((next() * 120 + 0.001) * 1e6) / 1e6,
      time: T0 + Math.floor(next() * 900),
    }));
    const recon = reconcileBridges({ hops, rows: [...base, ...noise], wallet: SUBJECT });
    assert.equal(confirmed(only(recon)), expected, `run ${run} changed a confirmed figure`);
  }
});