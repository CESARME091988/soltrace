// Checkpoint 2.5D.2.6 — contradictory refund evidence.
//
// An independent review reproduced three defects in requestLinkOf: the first
// identifier that matched short-circuited the function, so a contradicting
// identifier carried beside it was never read. A payment could name order xyz and
// still be credited to request xyz while stating a different deposit transaction,
// a different provider, or a different order inside a nested record.
//
// The rule now: collect every identifier from every source, reject on any
// contradiction with an explicit reason, and only then accept a match. A
// transaction signature shared by several requests never identifies one of them.
//
// Both the helper and the complete reconciliation pipeline are exercised, because
// a helper that rejects correctly still proves nothing about the ledger.
//
// Run with: node --test src/tests/phase25d26.test.mjs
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
const { reconcileBridges, refundCandidates, requestLinkOf } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const VAULT = 'VaultAccount1111111111111111111111111111111';
const VAULT2 = 'VaultAccount2222222222222222222222222222222';
const OTHER = 'OtherAccount1111111111111111111111111111111';
const T0 = 1_800_000_000;
const ORDER = 'xyz';
const OTHER_ORDER = 'abc';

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
  sig = 'A', i = 0, order = ORDER, legIndices = [0], time = T0, to = VAULT, units = 100, ...rest
}) => ({
  signature: sig,
  transferIndex: i,
  legIndices,
  bridgeId: 'relay',
  bridgeName: 'Relay',
  bridgeOrderId: order,
  direction: 'out',
  assetKey: 'SOL',
  units: String(units),
  decimals: 9,
  time,
  directionEvidence: 'the subject lost the asset in a transaction that invoked the bridge program',
  enrichment: 'pending',
  ...rest,
});

const only = recon => recon.requests[0];
const depositOf = (amount = 100) => [row({ sig: 'A', amount, value: amount })];
const incoming = (overrides = {}) => row({
  sig: 'R', from: OTHER, to: SUBJECT, amount: 100, value: 100, direction: 'in', time: T0 + 25, ...overrides,
});

const run = (rows, hopOverrides = {}) => reconcileBridges({ hops: [hop(hopOverrides)], rows, wallet: SUBJECT });

// The request object the helper reads, shaped as the pipeline builds it.
const request = (overrides = {}) => ({
  id: 'relay:xyz:A:0',
  bridgeId: 'relay',
  signature: 'A',
  time: T0,
  slot: null,
  orderId: ORDER,
  signatureSiblings: 1,
  deposit: { assetKey: 'SOL', amount: 100, account: VAULT, signature: 'A', transferIndex: 0 },
  ...overrides,
});

// ── 01: the three reproduced contradictions ───────────────

await test('a matching order id never overrides a contradicting deposit transaction', () => {
  const link = requestLinkOf({ orderId: ORDER, refundOfSignature: OTHER }, request());
  assert.equal(link?.conflict, 'signature', 'the row names a different deposit transaction');
  assert.ok(link.basis.length > 0, 'the rejection states what contradicts');
});

await test('a protocol message naming the order at another provider is rejected', () => {
  const link = requestLinkOf({ protocolMessage: { provider: 'mayan', orderId: ORDER } }, request());
  assert.equal(link?.conflict, 'provider', 'the nested message names a different bridge');
});

await test('a provider refund record naming the signature but a wrong order is rejected', () => {
  const link = requestLinkOf({ providerRefundRecord: { requestSignature: 'A', orderId: 'wrong', provider: 'relay' } }, request());
  assert.equal(link?.conflict, 'order', 'the nested record names a different order');
});

// ── 02: every identifier is collected before a match is accepted ──

await test('identifiers that all agree are accepted', () => {
  const link = requestLinkOf({ provider: 'relay', orderId: ORDER, refundOfSignature: 'A' }, request());
  assert.equal(link?.kind, 'order');
  assert.equal(link.conflict, undefined);
});

await test('a nested record whose identifiers agree is accepted', () => {
  const link = requestLinkOf({ providerRefundRecord: { provider: 'relay', orderId: ORDER, requestSignature: 'A' } }, request());
  assert.equal(link?.kind, 'record', 'the kind names the source the identifier came from');
  assert.equal(link.conflict, undefined);
});

await test('a contradiction inside a nested record beats a match on the transfer', () => {
  const link = requestLinkOf({ orderId: ORDER, providerRefundRecord: { orderId: 'wrong' } }, request());
  assert.equal(link?.conflict, 'order');
});

await test('a contradictory provider on the transfer beats a matching nested signature', () => {
  const link = requestLinkOf({ provider: 'mayan', providerRefundRecord: { requestSignature: 'A' } }, request());
  assert.equal(link?.conflict, 'provider');
});

await test('a contradiction is reported for every source that carries one', () => {
  const link = requestLinkOf({ orderId: 'wrong', protocolMessage: { provider: 'mayan' } }, request());
  assert.equal(link?.conflict, 'order');
  assert.ok(Array.isArray(link.conflicts) && link.conflicts.length >= 2, 'both contradictions are kept');
});

await test('an order id is not a match when the request records none', () => {
  const link = requestLinkOf({ orderId: OTHER_ORDER }, request({ orderId: '' }));
  assert.equal(link, null, 'an order id that cannot be compared identifies nothing');
});

await test('a transaction signature shared by several requests identifies none of them', () => {
  const link = requestLinkOf({ refundOfSignature: 'A' }, request({ signatureSiblings: 2 }));
  assert.equal(link?.shared, true);
  assert.match(link.basis, /2 bridge requests/, 'the reason names how many requests share it');
});

await test('a shared transaction signature is unique once an order id names the request', () => {
  const link = requestLinkOf({ refundOfSignature: 'A', orderId: ORDER }, request({ signatureSiblings: 2 }));
  assert.equal(link?.kind, 'order');
  assert.notEqual(link.shared, true);
});

await test('a payment carrying no identifier is not linked', () => {
  assert.equal(requestLinkOf({ refund: true }, request()), null);
});

// ── 03: the pipeline rejects all three and keeps the deposit outstanding ──

await test('pipeline: order match with a contradicting deposit transaction credits nothing', () => {
  const recon = run([...depositOf(), incoming({ orderId: ORDER, refundOfSignature: OTHER })]);
  const one = only(recon);
  assert.equal(one.refundedQuantity, 0);
  assert.equal(one.refundedUsd, 0);
  assert.equal(one.netOutstandingUsd, 100);
  assert.equal(one.refundConfidence, 'none');
  assert.equal(recon.metrics.verifiedRefundUsd, 0);
  const rejection = recon.refundRejections.find(entry => entry.signature === 'R');
  assert.equal(rejection?.reason, 'signature', 'the rejection reason is explicit');
});

await test('pipeline: a protocol message at another provider credits nothing', () => {
  const recon = run([...depositOf(), incoming({ protocolMessage: { provider: 'mayan', orderId: ORDER } })]);
  const one = only(recon);
  assert.equal(one.refundedQuantity, 0);
  assert.equal(one.netOutstandingUsd, 100);
  assert.equal(recon.metrics.verifiedRefundUsd, 0);
  assert.equal(recon.refundRejections.find(entry => entry.signature === 'R')?.reason, 'provider');
});

await test('pipeline: a refund record with a wrong order credits nothing', () => {
  const recon = run([...depositOf(), incoming({ providerRefundRecord: { requestSignature: 'A', orderId: 'wrong', provider: 'relay' } })]);
  const one = only(recon);
  assert.equal(one.refundedQuantity, 0);
  assert.equal(one.netOutstandingUsd, 100);
  assert.equal(recon.metrics.verifiedRefundUsd, 0);
  assert.equal(recon.refundRejections.find(entry => entry.signature === 'R')?.reason, 'order');
});

await test('pipeline: no contradiction ever reduces confirmed outstanding', () => {
  const cases = [
    incoming({ orderId: ORDER, refundOfSignature: OTHER }),
    incoming({ protocolMessage: { provider: 'mayan', orderId: ORDER } }),
    incoming({ providerRefundRecord: { requestSignature: 'A', orderId: 'wrong', provider: 'relay' } }),
    incoming({ orderId: OTHER_ORDER, refundOfSignature: OTHER }),
  ];
  for (const candidate of cases) {
    const recon = run([...depositOf(), candidate]);
    assert.equal(recon.metrics.verifiedRefundUsd, 0, 'confirmed refunds stay at zero');
    assert.equal(recon.metrics.outboundNetUsd, 100, 'the deposit stays fully outstanding');
  }
});

// ── 04: the protections this change must not break ────────

await test('a refund naming the order still verifies', () => {
  const recon = run([...depositOf(), incoming({ orderId: ORDER })]);
  const one = only(recon);
  assert.equal(one.refundConfidence, 'verified');
  assert.equal(one.refundedUsd, 100);
  assert.equal(one.netOutstandingUsd, 0);
  assert.equal(one.state, 'refunded');
});

await test('a delayed refund naming the order still verifies', () => {
  const one = only(run([...depositOf(), incoming({ orderId: ORDER, time: T0 + 86_400 })]));
  assert.equal(one.refundConfidence, 'verified');
  assert.equal(one.refundedQuantity, 100);
});

await test('a refund that precedes its request is still rejected', () => {
  const one = only(run([...depositOf(), incoming({ orderId: ORDER, time: T0 - 60 })]));
  assert.equal(one.refundedQuantity, 0);
  assert.equal(one.netOutstandingUsd, 100);
});

await test('a shared transaction signature credits neither request', () => {
  const rows = [
    row({ sig: 'A', i: 0, amount: 60, value: 60, to: VAULT }),
    row({ sig: 'A', i: 1, amount: 40, value: 40, to: VAULT2 }),
    incoming({ refundOfSignature: 'A', amount: 60, value: 60 }),
  ];
  const recon = reconcileBridges({
    hops: [hop({ i: 0, order: ORDER, legIndices: [0] }), hop({ i: 1, order: OTHER_ORDER, legIndices: [1], to: VAULT2 })],
    rows,
    wallet: SUBJECT,
  });
  assert.equal(recon.requests.length, 2);
  assert.equal(recon.metrics.verifiedRefundUsd, 0, 'a shared signature confirms nothing');
  assert.ok(recon.requests.every(entry => entry.refundedQuantity === 0));
  assert.ok(recon.requests.some(entry => entry.ambiguousRefundLocators.length === 1), 'the leg is disclosed as ambiguous');
});

await test('a shared transaction signature verifies the request its order id names', () => {
  const rows = [
    row({ sig: 'A', i: 0, amount: 60, value: 60, to: VAULT }),
    row({ sig: 'A', i: 1, amount: 40, value: 40, to: VAULT2 }),
    incoming({ refundOfSignature: 'A', orderId: OTHER_ORDER, amount: 60, value: 60 }),
  ];
  const recon = reconcileBridges({
    hops: [hop({ i: 0, order: ORDER, legIndices: [0] }), hop({ i: 1, order: OTHER_ORDER, legIndices: [1], to: VAULT2 })],
    rows,
    wallet: SUBJECT,
  });
  const named = recon.requests.find(entry => entry.orderId === OTHER_ORDER);
  const other = recon.requests.find(entry => entry.orderId === ORDER);
  assert.equal(named.refundConfidence, 'verified');
  assert.equal(named.refundedQuantity, 60);
  assert.equal(other.refundedQuantity, 0, 'the other request is untouched');
});

await test('a leg two requests are equally entitled to still credits neither', () => {
  const rows = [
    row({ sig: 'A', i: 0, amount: 60, value: 60, to: VAULT }),
    row({ sig: 'A', i: 1, amount: 40, value: 40, to: VAULT2 }),
    incoming({ amount: 60, value: 60, refundOfSignature: 'A' }),
  ];
  const recon = reconcileBridges({
    hops: [hop({ i: 0, order: ORDER, legIndices: [0] }), hop({ i: 1, order: OTHER_ORDER, legIndices: [1], to: VAULT2 })],
    rows,
    wallet: SUBJECT,
  });
  assert.equal(recon.metrics.verifiedRefundUsd, 0);
  assert.ok(recon.requests.every(entry => entry.refundedUsd === 0));
});

await test('a verified refund keeps its exact residual', () => {
  const one = only(run([
    row({ sig: 'A', amount: 100.123456789, units: '100123456789', value: 100 }),
    incoming({ amount: 40.000000001, units: '40000000001', value: 40, orderId: ORDER }),
  ]));
  assert.equal(one.refundConfidence, 'verified');
  assert.equal(one.netOutstandingExact, '60.123456788');
});

await test('a candidate carries the evidence behind its own classification', () => {
  const rows = [...depositOf(), incoming({ orderId: ORDER })];
  const one = only(run(rows));
  const [candidate] = refundCandidates({ request: one, rows, wallet: SUBJECT });
  assert.equal(candidate?.link, 'order', 'a classified candidate states the identity it used');
  assert.equal(candidate.confidence, 'verified');
});