// Executable checks for Phase 2.5B.3: subject scope, legacy/exact deduplication,
// strict ambiguity, missing indices, directional net labels, the CSV round trip
// and historical compatibility. Every check runs the production modules and
// compares computed output; none of them reads a source file to decide a result.
// Run with: node src/tests/phase25b3.test.mjs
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

const entry = `export * from '@/lib/transfer-identity';
export * from '@/lib/transfer-reconcile';
export * from '@/lib/value-moved-analytics';
export * from '@/lib/money-format';
export * from '@/lib/counterparty-scope';
export * from '@/lib/pricing-continuation';
export * from '@/lib/priced-csv';
export * from '@/components/trace/workspace/kpi-items';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  transferIdentity, transferLocator, hopOf, directionOf,
  reconcileRows, priceIndex, prepareRows, totalsOf, buildValueAnalytics, traceToFinal,
  netDirection, netText, summarizeCounterparties, pendingItems,
  buildPricedCsv, parsePricedCsv, kpiPrimary,
} = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const round6 = value => Math.round(value * 1e6) / 1e6;
const round2 = value => Math.round(value * 100) / 100;

const SOL = 'SOL';
const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const A = 'CounterpartyAAAA111111111111111111111111111111';
const B = 'CounterpartyBBBB222222222222222222222222222222';
const C = 'CounterpartyCCCC333333333333333333333333333333';
const PRICE = 60.08128392907718;

// A stored price row, exactly the shape PricedTransfer holds. `hop: undefined`
// leaves the index out entirely, as a historical record may.
const leg = ({
  sig = 'SIG', hop = 0, mint = SOL, amount = 1, price = PRICE, from = SUBJECT, to = A,
  confidence = 'exact', units, decimals, chain, source = 'coin_history', time = 1700000000,
}) => {
  const row = {
    signature: sig,
    block_time: time,
    mint,
    symbol: mint === SOL || mint === WSOL ? 'SOL' : 'TOK',
    amount,
    price_usd: price,
    value_usd: confidence === 'unpriced' ? 0 : round6(amount * price),
    point_time: time,
    source,
    confidence,
    note: '',
    from_address: from,
    to_address: to,
  };
  if (hop !== undefined && hop !== null) row.hop_index = hop;
  if (units !== undefined) row.units = units;
  if (decimals !== undefined) row.decimals = decimals;
  if (chain) row.chain = chain;
  return row;
};

const edge = (index, direction, address) => index.edgeTotals[`${direction}:${address}`];

// --- 1. subject scope ------------------------------------------------------
await test('1. a third-party transfer with a real value creates no subject relationship', () => {
  const third = leg({ sig: 'TP1', hop: 0, amount: 0.8, from: B, to: A });
  const index = priceIndex([third], SUBJECT);
  assert.equal(edge(index, 'in', B), undefined, 'the sender is not a subject source');
  assert.equal(edge(index, 'out', A), undefined, 'the recipient is not a subject destination');
  assert.deepEqual(index.edgeTotals, {}, 'no direct relationship exists at all');
  assert.equal(index.chips['TP1:0'].v, round6(0.8 * PRICE), 'the leg still carries its own stored price');
  const { totals } = buildValueAnalytics({ rows: [third], wallet: SUBJECT });
  assert.equal(totals.receivedUsd, 0, 'nothing arrived at the subject');
  assert.equal(totals.netOutUsd, 0, 'nothing left the subject');
  assert.equal(totals.grossUsd, 0, 'subject gross is empty');
  assert.equal(totals.netMovedUsd, 0, 'no net movement');
  assert.equal(totals.thirdPartyUsd, round2(0.8 * PRICE), 'it is disclosed as third-party value');
  assert.equal(totals.thirdPartyCount, 1);
  assert.equal(totals.transactionGrossUsd, round2(0.8 * PRICE), 'transaction-wide gross still counts it');
});

await test('2. a third-party transfer never becomes a counterparty figure', () => {
  const third = leg({ sig: 'TP2', hop: 0, amount: 0.8, from: B, to: A });
  const { byAddress, scope } = summarizeCounterparties([third], SUBJECT, { churn: new Set() });
  assert.equal(byAddress.size, 0, 'neither endpoint becomes a subject counterparty');
  assert.equal(scope.peerExcluded, 1);
  assert.equal(scope.inUsd + scope.outUsd, 0);
  const self = leg({ sig: 'TP2', hop: 1, amount: 1, from: SUBJECT, to: SUBJECT });
  const own = summarizeCounterparties([self], SUBJECT, { churn: new Set() });
  assert.equal(own.byAddress.size, 0, 'a transfer to itself is not a counterparty');
  assert.equal(own.scope.selfExcluded, 1);
  const { totals } = buildValueAnalytics({ rows: [self], wallet: SUBJECT });
  assert.equal(totals.selfCount, 1);
  assert.equal(totals.grossUsd, 0, 'a self transfer moves no value between parties');
  assert.equal(totals.transactionGrossUsd, round2(1 * PRICE), 'but it is still observed activity');
});

// --- 2. legacy and exact-unit records --------------------------------------
await test('3. a legacy row and the same row with exact units are one transfer', () => {
  const legacy = leg({ sig: 'DUP', hop: 0, amount: 0.8 });
  const exact = leg({ sig: 'DUP', hop: 0, amount: 0.8, units: '800000000', decimals: 9 });
  assert.equal(transferIdentity(legacy), transferIdentity(exact), 'the amount is one identity in two representations');
  const reconciled = reconcileRows([legacy, exact]);
  assert.equal(reconciled.counts.stored, 2);
  assert.equal(reconciled.counts.unique, 1, 'counted once');
  assert.equal(reconciled.counts.duplicates, 1);
  assert.equal(reconciled.legs[0].units, '800000000', 'the more complete record is the one kept');
  const prepared = prepareRows([legacy, exact], SUBJECT, () => false);
  const totals = totalsOf(prepared.rows, prepared.churn, prepared.reconcile);
  assert.equal(totals.grossUsd, round2(0.8 * PRICE), 'the combined total is not doubled');
  assert.equal(totals.pricedCount, 1);
  const index = priceIndex([legacy, exact], SUBJECT);
  assert.equal(Object.keys(index.chips).length, 1);
  assert.equal(index.ambiguous.length, 0);
  assert.equal(edge(index, 'out', A).usd, round2(0.8 * PRICE), 'the edge total is not doubled either');
});

await test('4. a resumed pricing run does not re-price or suppress the wrong transfer', () => {
  const item = {
    signature: 'RES', hopIndex: 0, mint: SOL, from: SUBJECT, to: A, units: '800000000', amount: 0.8,
  };
  item.locator = transferLocator(item);
  const legacy = leg({ sig: 'RES', hop: 0, amount: 0.8 });
  const first = pendingItems([item], [legacy]);
  assert.equal(first.pending.length, 0, 'a legacy row for the same transfer counts as done');
  assert.equal(first.done.length, 1);

  const otherRecipient = pendingItems([{ ...item, to: C }], [legacy]);
  assert.equal(otherRecipient.pending.length, 1, 'a different recipient at the same location stays pending');

  const otherSender = pendingItems([{ ...item, from: A }], [legacy]);
  assert.equal(otherSender.pending.length, 1, 'a different sender at the same location stays pending');

  const smaller = pendingItems([{ ...item, units: '1488440', amount: 0.00148844 }], [legacy]);
  assert.equal(smaller.pending.length, 1, 'a different amount at the same location stays pending');

  const sameTransferAgain = pendingItems([item, item], [legacy]);
  assert.equal(sameTransferAgain.done.length, 2, 'the same transfer twice is done twice, never re-priced');
});

// --- 3. strict ambiguity ---------------------------------------------------
const conflicts = [
  ['different recipient', { to: A }, { to: B }],
  ['different sender', { from: SUBJECT }, { from: B }],
  ['different asset', { mint: SOL }, { mint: USDC }],
  ['different exact amount', { units: '800000000', decimals: 9, amount: 0.8 }, { units: '900000000', decimals: 9, amount: 0.9 }],
];

for (const [name, left, right] of conflicts) {
  await test(`5. the same location with a ${name} is quarantined, not overwritten`, () => {
    const rows = [leg({ sig: 'C1', hop: 0, ...left }), leg({ sig: 'C1', hop: 0, ...right })];
    const index = priceIndex(rows, SUBJECT);
    assert.equal(index.chips['C1:0'], undefined, 'no price is attached to a contested location');
    assert.deepEqual(index.ambiguous, ['C1:0']);
    assert.equal(index.reconcile.conflictLocators, 1);
    assert.equal(index.reconcile.conflictRows, 2, 'both records are preserved as evidence');
    const { totals } = buildValueAnalytics({ rows, wallet: SUBJECT });
    assert.equal(totals.conflictRows, 2, 'and neither is counted');
    assert.equal(totals.grossUsd, 0);
  });
}

await test('6. conflicting records are excluded from the definitive figures and disclosed', () => {
  const rows = [
    leg({ sig: 'AMB', hop: 0, amount: 1, price: 10 }),
    leg({ sig: 'AMB', hop: 0, amount: 2, price: 10 }),
    leg({ sig: 'AMB', hop: 1, amount: 3, price: 10 }),
  ];
  const index = priceIndex(rows, SUBJECT);
  assert.equal(index.reconcile.stored, 3);
  assert.equal(index.reconcile.unique, 1, 'only the uncontested leg is a transfer');
  assert.equal(Object.keys(index.chips).length, 1);
  const { totals } = buildValueAnalytics({ rows, wallet: SUBJECT });
  assert.equal(totals.pricedCount, 1, 'the quarantined legs are not counted');
  assert.equal(totals.grossUsd, 30);
  assert.equal(totals.stored, 3, 'the stored population is still stated');
  assert.equal(totals.conflictRows, 2, 'and so is what was excluded');
  assert.equal(totals.conflictLocators, 1);
});

// --- 4. missing, invalid and zero indices ----------------------------------
await test('7. a missing transfer index never becomes index zero', () => {
  const missing = {
    signature: 'NOIDX', mint: SOL, amount: 1, price_usd: 60, value_usd: 60, confidence: 'exact',
    from_address: SUBJECT, to_address: A, block_time: 1,
  };
  assert.equal(hopOf(missing), null, 'the index is unknown, not zero');
  assert.equal(transferLocator(missing), 'NOIDX:?', 'the locator says so');
  const index = priceIndex([missing], SUBJECT);
  assert.equal(index.chips['NOIDX:0'], undefined, 'index zero is left for a real index zero');
  assert.equal(Object.keys(index.chips).length, 0, 'no price is attached without a location');
  assert.equal(index.reconcile.unresolved, 1);
  const prepared = prepareRows([missing], SUBJECT, () => false);
  // 2.5B.4: an unverified transfer association is potential value, never
  // confirmed value. Its stored valuation is disclosed, not summed.
  assert.equal(prepared.rows.length, 0, 'an unverified association is not a confirmed transfer');
  const totals = totalsOf(prepared.rows, prepared.churn, prepared.reconcile, prepared);
  assert.equal(totals.grossUsd, 0, 'its stored value never enters confirmed subject gross');
  assert.equal(totals.unresolvedPotentialUsd, 60, 'the value it carries is disclosed as potential');
  assert.equal(totals.unresolved, 1, 'and the record is disclosed as unresolved');
});

await test('8. an invalid transfer index is unresolved, never zero', () => {
  for (const bad of [-1, 1.5, 'abc', '', null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(hopOf({ signature: 'X', hop_index: bad }), null, `index ${String(bad)} is not an index`);
  }
  assert.equal(hopOf({ signature: 'X', hopIndex: '3' }), 3, 'a canonical integer string is an index');
  assert.equal(hopOf({ signature: 'X', hopIndex: '-2' }), null, 'a negative string is not');
  assert.equal(transferLocator({ signature: 'X', hop_index: -1 }), 'X:?');
});

await test('9. an observed index of zero is a real index', () => {
  assert.equal(hopOf({ signature: 'Z', hop_index: 0 }), 0);
  const index = priceIndex([leg({ sig: 'Z', hop: 0, amount: 2 })], SUBJECT);
  assert.ok(index.chips['Z:0'], 'index zero keeps its own price');
  assert.equal(index.reconcile.unresolved, 0);
  assert.equal(index.ambiguous.length, 0);
});

await test('10. identical repeated transfers at different indices stay two transfers', () => {
  const rows = [leg({ sig: 'R', hop: 0, amount: 0.5 }), leg({ sig: 'R', hop: 1, amount: 0.5 })];
  const reconciled = reconcileRows(rows);
  assert.equal(reconciled.counts.unique, 2, 'the index separates them');
  assert.equal(reconciled.counts.duplicates, 0);
  const index = priceIndex(rows, SUBJECT);
  assert.equal(Object.keys(index.chips).length, 2);
  assert.equal(index.ambiguous.length, 0);
  assert.equal(edge(index, 'out', A).usd, round2(0.5 * PRICE * 2), 'both are counted on the edge');
});

await test('11. the same identifiers on two chains are contradictory, not merged', () => {
  const solana = leg({ sig: 'CH', hop: 0, chain: 'solana' });
  const ethereum = leg({ sig: 'CH', hop: 0, chain: 'ethereum' });
  assert.notEqual(transferIdentity(solana), transferIdentity(ethereum), 'the chain is part of the identity');
  const index = priceIndex([solana, ethereum], SUBJECT);
  assert.equal(index.chips['CH:0'], undefined);
  assert.deepEqual(index.ambiguous, ['CH:0']);
  assert.equal(index.reconcile.conflictRows, 2);
});

// --- 5. subject and transaction-wide totals --------------------------------
await test('12. subject gross and transaction-wide gross reconcile with their populations', () => {
  const rows = [
    leg({ sig: 'G', hop: 0, amount: 1, price: 60, from: A, to: SUBJECT }),
    leg({ sig: 'G', hop: 1, amount: 0.5, price: 60 }),
    leg({ sig: 'G', hop: 2, amount: 2, price: 60, from: B, to: A }),
    leg({ sig: 'G', hop: 3, amount: 1, price: 60, from: SUBJECT, to: SUBJECT }),
  ];
  const { totals } = buildValueAnalytics({ rows, wallet: SUBJECT });
  assert.equal(totals.subjectGrossUsd, 90, '60 in and 30 out');
  assert.equal(totals.grossUsd, 90, 'the headline gross is the subject gross');
  assert.equal(totals.transactionGrossUsd, 270, 'every priced leg once');
  assert.equal(totals.thirdPartyUsd, 120);
  assert.equal(totals.selfUsd, 60);
  assert.equal(totals.receivedUsd, 60);
  assert.equal(totals.netOutUsd, 30);
  assert.equal(totals.netMovedUsd, -30);
  assert.equal(totals.netDrainedUsd, -30);
  assert.equal(totals.pricedCount, 2, 'the coverage denominator is the subject legs');
  assert.equal(totals.transactionPricedCount, 4, 'the transaction denominator is every leg');
  const parts = totals.subjectGrossUsd + totals.thirdPartyUsd + totals.selfUsd;
  assert.equal(parts, totals.transactionGrossUsd, 'the three populations add up to the transaction total');
});

await test('13. an unpriced subject leg is in the denominator but not in any dollar figure', () => {
  const rows = [
    leg({ sig: 'U', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'U', hop: 1, amount: 2, confidence: 'unpriced', price: 0 }),
    leg({ sig: 'U', hop: 2, amount: 1, price: 60, from: B, to: A }),
  ];
  const { totals } = buildValueAnalytics({ rows, wallet: SUBJECT });
  assert.equal(totals.pricedCount, 1);
  assert.equal(totals.unpricedCount, 1);
  assert.equal(totals.grossUsd, 60);
  assert.equal(totals.transactionPricedCount, 2);
  assert.equal(totals.transactionUnpricedCount, 1);
});

// --- 6. directional net labels --------------------------------------------
await test('14. a net figure reads as a direction, and keeps its signed value', () => {
  const inflow = netDirection(-11.24);
  assert.equal(inflow.label, 'Net inflow');
  assert.equal(inflow.value, '$11.24');
  assert.ok(inflow.signed.includes('11.24') && inflow.signed !== inflow.value, 'the signed figure is kept apart');
  assert.equal(netText(-11.24), 'Net inflow $11.24');
  const outflow = netDirection(11.24);
  assert.equal(outflow.label, 'Net outflow');
  assert.equal(netText(11.24), 'Net outflow $11.24');
  assert.equal(netDirection(0).label, 'Balanced');
  assert.equal(netText(0), 'Balanced $0.00');
  assert.equal(netDirection(null).label, 'Net observed movement', 'no figure is not a direction');
  const priced = { totals: { netMovedUsd: -11.24, grossUsd: 100, pricedCount: 1, unpricedCount: 0, exitedUsd: 0 } };
  assert.equal(kpiPrimary({}, priced).find(item => item.id === 'net').label, 'Net inflow');
  const outward = { totals: { ...priced.totals, netMovedUsd: 11.24 } };
  assert.equal(kpiPrimary({}, outward).find(item => item.id === 'net').label, 'Net outflow');
  const balanced = { totals: { ...priced.totals, netMovedUsd: 0 } };
  assert.equal(kpiPrimary({}, balanced).find(item => item.id === 'net').label, 'Balanced');
  assert.match(kpiPrimary({}, outward).find(item => item.id === 'net').full, /Signed value \+/, 'the formula and sign stay in the detail');
});

// --- 7. CSV round trip ----------------------------------------------------
await test('15. the exported CSV recalculates to the figures it reports', () => {
  const rows = [
    leg({ sig: 'E', hop: 0, amount: 0.8, from: SUBJECT, to: A }),
    leg({ sig: 'E', hop: 1, amount: 0.00148844, from: SUBJECT, to: A }),
    leg({ sig: 'E', hop: 2, amount: 0.5, from: A, to: SUBJECT, time: 1700000001 }),
    leg({ sig: 'E', hop: 3, amount: 2, from: B, to: C }),
    leg({ sig: 'E', hop: 4, amount: 1, confidence: 'unpriced', price: 0 }),
  ];
  const prepared = prepareRows(rows, SUBJECT, () => false);
  const totals = totalsOf(prepared.rows, prepared.churn, prepared.reconcile);
  const final = traceToFinal(prepared.rows, prepared.churn, SUBJECT, () => null, () => null);
  const { csv, count } = buildPricedCsv({
    rows: prepared.rows, churn: prepared.churn, churnInfo: prepared.churnInfo, totals, final, reconcile: prepared.reconcile,
  });
  const parsed = parsePricedCsv(csv);
  assert.equal(count, prepared.rows.length);
  assert.equal(parsed.rows.length, prepared.rows.length, 'every transfer is a line');
  assert.equal(new Set(parsed.rows.map(row => row.identity)).size, parsed.rows.length, 'every line has its own identity');

  const value = text => (text === '' ? 0 : Number(text));
  const sum = pick => parsed.rows.reduce((acc, row) => acc + value(row.value_usd) * pick(row), 0);
  const out = sum(row => (row.direction === 'out' ? 1 : 0));
  const inbound = sum(row => (row.direction === 'in' ? 1 : 0));
  const all = sum(() => 1);
  assert.equal(round2(out - inbound), Number(parsed.summary.net_value_moved_incl_churn_usd), 'signed net recalculates from the file');
  assert.equal(round2(out + inbound), Number(parsed.summary.subject_gross_incl_churn_usd), 'subject gross recalculates');
  assert.equal(round2(all), Number(parsed.summary.transaction_gross_incl_churn_usd), 'transaction gross recalculates');
  assert.equal(parsed.summary.net_movement_formula, 'outflow_minus_inflow');
  assert.equal(
    parsed.summary.net_movement_direction,
    Number(parsed.summary.net_value_moved_incl_churn_usd) > 0 ? 'outflow' : Number(parsed.summary.net_value_moved_incl_churn_usd) < 0 ? 'inflow' : 'balanced',
    'the direction line agrees with the signed figure',
  );
  const churnFreeOut = parsed.rows
    .filter(row => row.direction === 'out' && row.churn === 'no')
    .reduce((acc, row) => acc + value(row.value_usd), 0);
  assert.equal(round2(churnFreeOut), Number(parsed.summary.net_value_out_excl_churn_usd), 'the churn-free outflow recalculates');
  const line = parsed.rows.find(row => row.hop === '0' && row.direction === 'out');
  assert.equal(round2(value(line.value_usd)), round2(0.8 * PRICE), 'each line carries its own value');
  assert.equal(Number(parsed.summary.subject_priced_legs) + Number(parsed.summary.subject_unpriced_legs), totals.pricedCount + totals.unpricedCount);
  assert.equal(Number(parsed.summary.third_party_legs), totals.thirdPartyCount);
});

// --- 8. historical compatibility ------------------------------------------
await test('16. a saved investigation without the new fields still reconciles', () => {
  const old = [
    leg({ sig: 'H', hop: 0, amount: 0.8 }),
    leg({ sig: 'H', hop: 2, amount: 0.00148844 }),
    leg({ sig: 'H', hop: 3, amount: 0.5, from: A, to: SUBJECT, time: 1700000001 }),
  ];
  for (const row of old) {
    assert.equal('units' in row, false);
    assert.equal('chain' in row, false);
    assert.equal('identity' in row, false);
  }
  const index = priceIndex(old, SUBJECT);
  assert.equal(index.chips['H:0'].v, round6(0.8 * PRICE));
  assert.equal(index.chips['H:2'].v, round6(0.00148844 * PRICE));
  assert.equal(index.reconcile.unresolved, 0);
  assert.equal(index.ambiguous.length, 0);
  const { totals } = buildValueAnalytics({ rows: old, wallet: SUBJECT });
  assert.equal(totals.pricedCount, 3);
  assert.equal(totals.receivedUsd, round2(0.5 * PRICE));
  assert.equal(totals.netOutUsd, round2(0.8 * PRICE + 0.00148844 * PRICE));
  assert.equal(totals.netMovedUsd, round2((0.8 + 0.00148844 - 0.5) * PRICE));
  // The same historical row, later stored with exact units, is one transfer.
  const upgraded = { ...old[0], units: '800000000', decimals: 9 };
  assert.equal(reconcileRows([old[0], upgraded]).counts.unique, 1);
  assert.equal(reconcileRows([old[0], upgraded]).counts.duplicates, 1);
});

await test('17. a historical row without an index falls back only on a unique transfer', () => {
  const resolved = [leg({ sig: 'F', hop: 0, amount: 0.8 }), leg({ sig: 'F', hop: 1, amount: 0.4, to: B })];
  const same = { signature: 'F', mint: SOL, amount: 0.8, value_usd: 48.065027, confidence: 'exact', from_address: SUBJECT, to_address: A, block_time: 1700000000 };
  const matched = reconcileRows([...resolved, same]);
  assert.equal(matched.counts.unique, 2, 'the record joins the unique transfer it matches');
  assert.equal(matched.counts.unresolved, 0);
  assert.equal(matched.duplicates[0].reason, 'fallback match on a unique transfer');

  const ambiguous = { ...same, to_address: C };
  const unmatched = reconcileRows([...resolved, ambiguous]);
  // 2.5B.4: it is kept, but as potential evidence: no confirmed transfer, no price.
  assert.equal(unmatched.counts.unique, 2, 'a record matching no single transfer is not a confirmed transfer');
  assert.equal(unmatched.counts.unresolved, 1);
  assert.equal(unmatched.potential.length, 1, 'it is preserved as potential evidence');
  assert.equal(unmatched.potential[0].associationVerified, false);
  const index = priceIndex([...resolved, ambiguous], SUBJECT);
  assert.equal(index.chips['F:?'], undefined, 'and it is never given another transfer price');
});

await test('18. a direction is one of the five states on every surface', () => {
  assert.equal(directionOf(leg({}), SUBJECT), 'out');
  assert.equal(directionOf(leg({ from: A, to: SUBJECT }), SUBJECT), 'in');
  assert.equal(directionOf(leg({ from: SUBJECT, to: SUBJECT }), SUBJECT), 'self');
  assert.equal(directionOf(leg({ from: B, to: A }), SUBJECT), 'peer');
  assert.equal(directionOf(leg({ from: '', to: A }), SUBJECT), 'unknown');
  const { totals } = buildValueAnalytics({ rows: [leg({ sig: 'D', hop: 0, from: B, to: A })], wallet: SUBJECT });
  assert.equal(totals.thirdPartyCount, 1);
  assert.equal(totals.unknownCount, 0);
});

await test('19. the churn-free and churn-included figures keep their own definitions', () => {
  const rows = [
    leg({ sig: 'K', hop: 0, amount: 1, price: 60, from: SUBJECT, to: A, time: 1700000000 }),
    leg({ sig: 'K', hop: 1, amount: 1, price: 60, from: A, to: SUBJECT, time: 1700000005 }),
  ];
  const prepared = prepareRows(rows, SUBJECT, () => false);
  assert.equal(prepared.churn.size, 2, 'the round trip is recognised');
  const totals = totalsOf(prepared.rows, prepared.churn, prepared.reconcile);
  assert.equal(totals.grossUsd, 120, 'gross keeps the churn');
  assert.equal(totals.netMovedUsd, 0, 'and the round trip cancels out');
  assert.equal(totals.netOutUsd, 0, 'nothing was sent for good');
  assert.equal(totals.receivedUsd, 0, 'and nothing arrived for good');
  assert.equal(totals.churnCount, 2);
});

// --- an unpriced population is never exported as a zero ---------------------
await test('CSV: unpriced legs export no value, and an absent net is not called balanced', () => {
  // A legacy row can carry a stored price and a stored 0 for a transfer the
  // pricing run never actually valued. The export must state neither.
  const rows = [
    leg({ sig: 'U1', amount: 500, confidence: 'unpriced', from: A, to: SUBJECT }),
    leg({ sig: 'U2', amount: 250, confidence: 'unpriced', from: SUBJECT, to: B, hop: 1 }),
  ];
  const prepared = prepareRows(rows, SUBJECT, () => false);
  const totals = { ...totalsOf(prepared.rows, prepared.churn, prepared.reconcile), netMovedUsd: null };
  const { csv } = buildPricedCsv({
    rows: prepared.rows,
    churn: prepared.churn,
    churnInfo: { usd: 0, txCount: 0, legs: 0 },
    totals,
    final: {
      usd: 0, bridgesUsd: 0, bridgeCount: 0, exchangesUsd: 0, exchangeCount: 0,
      counterpartiesUsd: 0, notTracedUsd: 0, notTracedCount: 0,
    },
  });
  const parsed = parsePricedCsv(csv);
  assert.equal(parsed.rows.length, 2);
  for (const row of parsed.rows) {
    assert.equal(row.value_usd, '', 'an unpriced leg exports no dollar value');
    assert.equal(row.price_usd, '', 'and no price');
  }
  assert.equal(parsed.summary.net_value_moved_incl_churn_usd, '', 'an absent net exports as an empty cell');
  assert.equal(parsed.summary.net_movement_direction, 'unknown', 'and it is not labelled balanced');
  assert.equal(parsed.summary.subject_unpriced_legs, '2', 'the denominator still states what is unpriced');
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);