// Checkpoint 2.5D.2.5 — refund causality and request identity.
//
// Every check calls the production functions in src/lib/bridge-reconciliation.js
// with controlled evidence. No assertion inspects source text: each one asserts a
// computed classification, quantity or state.
//
// The two rules under test:
//   causality   a refund can never precede the request it would return, and a
//               request identifier never overrides that
//   identity    a generic refund statement (flag, kind, order type) says a payment
//               may be a refund; it never says which request it returns
//
// Run with: node --test src/tests/phase25d25.test.mjs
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
const { reconcileBridges, refundCandidates, refundClaimOf, requestLinkOf, refundOrderingOf } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const VAULT = 'VaultAccount1111111111111111111111111111111';
const OTHER = 'OtherAccount1111111111111111111111111111111';
const THIRD = 'ThirdAccount1111111111111111111111111111111';

const T0 = 1_800_000_000;
const ORDER = 'xyz';

const row = ({
  sig, i = 0, from = SUBJECT, to = VAULT, mint = 'SOL', symbol = 'SOL', amount, units, value,
  time = T0, direction = 'out', confidence = 'exact', ...rest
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
  ...rest,
});

const hop = ({
  sig = 'A', i = 0, order = ORDER, direction = 'out', assetKey = 'SOL', units = 100, decimals = 9,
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
  units: String(units),
  decimals,
  time,
  directionEvidence: 'the subject lost the asset in a transaction that invoked the bridge program',
  enrichment,
  ...rest,
});

const only = recon => recon.requests[0];
const depositOf100 = () => [row({ sig: 'A', amount: 100, value: 100 })];

function incoming(overrides = {}) {
  return row({
    sig: 'R', from: OTHER, to: SUBJECT, amount: 100, value: 100, direction: 'in', time: T0 + 25, ...overrides,
  });
}

const run = (rows, hopOverrides = {}) => reconcileBridges({ hops: [hop(hopOverrides)], rows, wallet: SUBJECT });

// ── 01: the three reproduced cases ────────────────────────

await test('a generic refund flag before the deposit confirms nothing', () => {
  const request = only(run([...depositOf100(), incoming({ amount: 20, value: 20, time: T0 - 3_600, refund: true })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.refundedUsd, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'none');
  assert.equal(request.state, 'pending');
});

await test('a generic refund flag before the deposit is rejected even at the deposit size', () => {
  // Causality alone decides this: the quantity answers the deposit and the flag is
  // set, but the payment precedes the request it would return.
  const request = only(run([...depositOf100(), incoming({ time: T0 - 3_600, refund: true })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.possibleRefundQuantity, 0, 'a payment that precedes the request is not even a candidate');
});

await test('a generic refund flag 45 seconds later stays possible', () => {
  const request = only(run([...depositOf100(), incoming({ time: T0 + 45, refund: true })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'possible');
  assert.equal(request.possibleRefundQuantity, 100);
  assert.equal(request.state, 'pending');
});

await test('a generic refund flag 24 hours later is unrelated', () => {
  const request = only(run([...depositOf100(), incoming({ time: T0 + 86_400, refund: true })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'none');
  assert.equal(request.possibleRefundQuantity, 0);
});

await test('a generic refund flag never confirms a refund at any interval', () => {
  const times = [-86_400, -3_600, -1, 0, 1, 45, 900, 901, 86_400];
  for (const offset of times) {
    const recon = run([...depositOf100(), incoming({ time: T0 + offset, refund: true, kind: 'refund', orderType: 'refund' })]);
    assert.equal(recon.metrics.verifiedRefundUsd, 0, `offset ${offset} must confirm nothing`);
    assert.equal(only(recon).netOutstandingUsd, 100, `offset ${offset} leaves the deposit outstanding`);
  }
});

// ── 02: the generic statement is not identity ─────────────

await test('a different sender with no request linkage is not a verified refund', () => {
  const request = only(run([...depositOf100(), incoming({ from: THIRD, time: T0 + 25, refund: true })]));
  assert.notEqual(request.refundConfidence, 'verified');
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
});

await test('every generic refund statement is read as a claim only', () => {
  for (const shape of [{ refund: true }, { providerRefund: true }, { refundInstruction: true }, { kind: 'refund' }, { orderType: 'refund' }]) {
    assert.equal(refundClaimOf(incoming(shape)), true, `${Object.keys(shape)[0]} is a refund claim`);
    assert.equal(requestLinkOf(incoming(shape), { bridgeId: 'relay', orderId: ORDER, signature: 'A' }), null, `${Object.keys(shape)[0]} identifies no request`);
  }
});

await test('request identity is accepted only from a field that names the request', () => {
  const request = { bridgeId: 'relay', orderId: ORDER, signature: 'A' };
  assert.equal(requestLinkOf(incoming({ orderId: ORDER }), request)?.kind, 'order');
  assert.equal(requestLinkOf(incoming({ refundOfSignature: 'A' }), request)?.kind, 'deposit');
  assert.equal(requestLinkOf(incoming({ protocolMessage: { requestSignature: 'A' } }), request)?.kind, 'protocol');
  assert.equal(requestLinkOf(incoming({ providerRefundRecord: { orderId: ORDER, provider: 'relay' } }), request)?.kind, 'record');
  assert.equal(requestLinkOf(incoming({ orderId: 'other' }), request)?.conflict, 'order');
});

// ── 03: causality over identity ───────────────────────────

await test('a matching provider order received before initiation is rejected', () => {
  const request = only(run([...depositOf100(), incoming({ orderId: ORDER, time: T0 - 60 })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.refundedUsd, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'none');
  assert.equal(request.state, 'pending');
});

await test('a deposit-transaction reference before the deposit is rejected too', () => {
  const request = only(run([...depositOf100(), incoming({ refundOfSignature: 'A', time: T0 - 1 })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
});

await test('a verified delayed refund with a matching request still confirms', () => {
  const request = only(run([...depositOf100(), incoming({ orderId: ORDER, time: T0 + 86_400 })]));
  assert.equal(request.refundConfidence, 'verified');
  assert.equal(request.refundedQuantity, 100);
  assert.equal(request.netOutstandingUsd, 0);
  assert.equal(request.state, 'refunded');
});

// ── 04: provider identifiers ──────────────────────────────

await test('conflicting provider order identifiers confirm nothing', () => {
  const request = only(run([...depositOf100(), incoming({ orderId: 'abc', time: T0 + 30 })]));
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  assert.equal(request.refundConfidence, 'none', 'a contradiction blocks every weaker fallback');
});

await test('the same order identifier at a different provider is not this request', () => {
  const request = only(run([...depositOf100(), incoming({ orderId: ORDER, provider: 'mayan', time: T0 + 30 })]));
  assert.equal(request.refundConfidence, 'none');
  assert.equal(request.refundedQuantity, 0);
  assert.equal(request.netOutstandingUsd, 100);
  // The same identifier at the same provider is the request.
  const confirmed = only(run([...depositOf100(), incoming({ orderId: ORDER, provider: 'relay', time: T0 + 30 })]));
  assert.equal(confirmed.refundConfidence, 'verified');
  assert.equal(confirmed.netOutstandingUsd, 0);
});

// ── 05: shared evidence across requests ───────────────────

await test('a generic refund flag on one leg shared by two requests confirms neither', () => {
  const recon = reconcileBridges({
    hops: [hop({ sig: 'A', order: '1' }), hop({ sig: 'B', order: '2' })],
    rows: [
      row({ sig: 'A', amount: 100, value: 100 }),
      row({ sig: 'B', amount: 100, value: 100 }),
      incoming({ from: VAULT, time: T0 + 30, refund: true }),
    ],
    wallet: SUBJECT,
  });
  assert.equal(recon.metrics.verifiedRefundUsd, 0);
  assert.equal(recon.metrics.outboundNetUsd, 200);
  assert.equal(recon.metrics.ambiguousRefunds, 2);
});

// ── 06: timestamps and ordering ───────────────────────────

await test('a missing timestamp confirms nothing', () => {
  const unlinked = only(run([...depositOf100(), incoming({ time: 0, refund: true })]));
  assert.equal(unlinked.refundedQuantity, 0);
  assert.equal(unlinked.netOutstandingUsd, 100);
  assert.equal(unlinked.refundConfidence, 'none');
  // Identified but unordered: the uncertainty is preserved, never resolved upward.
  const linked = only(run([...depositOf100(), incoming({ orderId: ORDER, time: 0 })]));
  assert.equal(linked.refundConfidence, 'possible');
  assert.equal(linked.refundedQuantity, 0);
  assert.equal(linked.netOutstandingUsd, 100);
});

await test('equal timestamps with known ordering confirm the refund', () => {
  const request = only(run(
    [...depositOf100(), incoming({ orderId: ORDER, time: T0, slot: 101 })],
    { slot: 100 },
  ));
  assert.equal(request.refundConfidence, 'verified');
  assert.equal(request.refundedQuantity, 100);
  assert.equal(request.netOutstandingUsd, 0);
  // A slot that places the payment before the request is a contradiction.
  const before = only(run(
    [...depositOf100(), incoming({ orderId: ORDER, time: T0, slot: 99 })],
    { slot: 100 },
  ));
  assert.equal(before.refundedQuantity, 0);
  assert.equal(before.netOutstandingUsd, 100);
});

await test('equal timestamps without reliable ordering stay uncertain', () => {
  const noSlots = only(run([...depositOf100(), incoming({ orderId: ORDER, time: T0 })]));
  assert.equal(noSlots.refundConfidence, 'possible');
  assert.equal(noSlots.refundedQuantity, 0);
  assert.equal(noSlots.netOutstandingUsd, 100);
  // Equal slots order nothing either.
  const sameSlot = only(run([...depositOf100(), incoming({ orderId: ORDER, time: T0, slot: 100 })], { slot: 100 }));
  assert.equal(sameSlot.refundConfidence, 'possible');
  assert.equal(sameSlot.refundedQuantity, 0);
  assert.equal(refundOrderingOf(incoming({ time: T0 }), { time: T0 }), 'unknown');
});

// ── 07: preserved protections ─────────────────────────────

await test('the unrelated-transfer protections still hold', () => {
  const equal = only(run([...depositOf100(), incoming()]));
  assert.equal(equal.refundedQuantity, 0);
  assert.equal(equal.refundConfidence, 'possible');
  const smaller = only(run([...depositOf100(), incoming({ amount: 20, value: 20 })]));
  assert.equal(smaller.refundConfidence, 'none');
  const dust = only(run([...depositOf100(), incoming({ amount: 0.1, value: 0.1 })]));
  assert.equal(dust.refundConfidence, 'none');
  const third = only(run([...depositOf100(), incoming({ from: THIRD })]));
  assert.equal(third.refundConfidence, 'possible');
  assert.equal(third.refundedQuantity, 0);
});

await test('a candidate carries the evidence that admitted it', () => {
  const request = {
    bridgeId: 'relay', orderId: ORDER, signature: 'A', time: T0,
    deposit: { assetKey: 'SOL', amount: 100, account: VAULT, signature: 'A', row: row({ sig: 'A', amount: 100 }) },
  };
  const [candidate] = refundCandidates({ request, rows: [incoming({ orderId: ORDER, time: T0 + 30 })], wallet: SUBJECT });
  assert.equal(candidate.confidence, 'verified');
  assert.equal(candidate.link, 'order');
  assert.equal(candidate.ordering, 'after');
  assert.match(candidate.linkBasis, /provider order xyz/);
});

// ── 08: randomized ────────────────────────────────────────

await test('randomized timing never confirms a generic refund flag', () => {
  let seed = 13;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let runIndex = 0; runIndex < 200; runIndex += 1) {
    const offset = Math.round((next() - 0.6) * 200_000);
    const amount = Math.round((next() * 120 + 0.001) * 1e6) / 1e6;
    const recon = run([...depositOf100(), incoming({ amount, value: amount, time: T0 + offset, refund: true })]);
    assert.equal(recon.metrics.verifiedRefundUsd, 0, `run ${runIndex} confirmed a generic flag`);
    assert.equal(only(recon).netOutstandingUsd, 100, `run ${runIndex} reduced the outstanding value`);
  }
});

await test('randomized orderings of identified refunds agree', () => {
  const hops = [hop({ sig: 'A', order: '1' }), hop({ sig: 'B', order: '2' })];
  const rows = [
    row({ sig: 'A', amount: 100, value: 100 }),
    row({ sig: 'B', amount: 100, value: 100 }),
    incoming({ sig: 'R1', from: OTHER, amount: 100, orderId: '1', time: T0 + 20 }),
    incoming({ sig: 'R2', from: OTHER, amount: 100, orderId: '2', time: T0 - 20 }),
    incoming({ sig: 'R3', from: VAULT, amount: 100, time: T0 + 40, refund: true }),
  ];
  const signature = recon => recon.requests
    .map(request => [request.id, request.refundConfidence, request.refundedQuantity, request.possibleRefundQuantity, request.netOutstandingQuantity].join('|'))
    .sort()
    .join(';');
  const expected = signature(reconcileBridges({ hops, rows, wallet: SUBJECT }));
  assert.equal(expected, signature(reconcileBridges({ hops: [...hops].reverse(), rows: [...rows].reverse(), wallet: SUBJECT })));
  let seed = 3;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const shuffle = list => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  for (let runIndex = 0; runIndex < 100; runIndex += 1) {
    const recon = reconcileBridges({ hops: shuffle(hops), rows: shuffle(rows), wallet: SUBJECT });
    assert.equal(signature(recon), expected, `ordering ${runIndex} changed the allocation`);
  }
});