// Executable checks for Phase 2.5B.4: three separate financial evidence
// populations (confirmed value, unresolved potential value, conflicting valuation
// evidence), a deterministic valuation-conflict policy, order independence, and
// reopening a historical investigation without repricing.
//
// Every check runs the production modules. None of them reads a source file to
// decide a result.
// Run with: node src/tests/phase25b4.test.mjs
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
export * from '@/lib/counterparty-scope';
export * from '@/lib/priced-csv';
export * from '@/lib/money-flow';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const {
  reconcileRows, resolveValuation, valuationReconciles, valuationAuthority, VALUATION_TOLERANCE,
  priceIndex, prepareRows, totalsOf, buildValueAnalytics, reconcileSummary,
  summarizeCounterparties, buildPricedCsv, parsePricedCsv, buildMoneyFlow,
} = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const round6 = value => Math.round(value * 1e6) / 1e6;
const round2 = value => Math.round(value * 100) / 100;

const SOL = 'SOL';
const SUBJECT = 'SubjectWallet111111111111111111111111111111';
const A = 'CounterpartyAAAA111111111111111111111111111111';
const B = 'CounterpartyBBBB222222222222222222222222222222';
const C = 'CounterpartyCCCC333333333333333333333333333333';
const PRICE = 60.08128392907718;
const T0 = 1700000000;

// A stored price row, in the shape PricedTransfer holds. `value` overrides the
// stored USD figure so a contradictory valuation can be constructed; `hop`
// undefined leaves the index out, as a historical record may.
const leg = ({
  sig = 'SIG', hop = 0, mint = SOL, amount = 1, price = PRICE, value, from = SUBJECT, to = A,
  confidence = 'exact', units, decimals, chain, source = 'coin_history', time = T0,
}) => {
  const row = {
    signature: sig,
    block_time: time,
    mint,
    symbol: 'SOL',
    amount,
    price_usd: price,
    value_usd: value ?? (confidence === 'unpriced' ? 0 : round6(amount * price)),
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

const totalsFor = (rows, wallet = SUBJECT) => {
  const prepared = prepareRows(rows, wallet, () => false);
  return { prepared, totals: totalsOf(prepared.rows, prepared.churn, prepared.reconcile, prepared) };
};

// Everything a reader could see, in a form two orderings can be compared on.
const fingerprint = (rows, wallet = SUBJECT) => {
  const { prepared, totals } = totalsFor(rows, wallet);
  const index = priceIndex(rows, wallet);
  return {
    subjectGross: totals.subjectGrossUsd,
    transactionGross: totals.transactionGrossUsd,
    received: totals.receivedUsd,
    sent: totals.movedOutUsd,
    net: totals.netMovedUsd,
    thirdParty: totals.thirdPartyUsd,
    self: totals.selfUsd,
    potential: totals.unresolvedPotentialUsd,
    unresolved: totals.unresolvedCount,
    valuationConflicts: totals.valuationConflictCount,
    conflictLow: totals.valuationConflictLowUsd,
    conflictHigh: totals.valuationConflictHighUsd,
    priced: totals.pricedCount,
    unpriced: totals.unpricedCount,
    confirmed: totals.confirmedTransfers,
    stored: totals.stored,
    duplicates: totals.duplicates,
    identityConflicts: totals.conflictRows,
    churn: [...prepared.churn].sort(),
    chips: Object.keys(index.chips).sort(),
    unresolvedLocators: [...index.unresolvedLocators].sort(),
    conflictedLocators: [...index.valuationConflicts].sort(),
  };
};

// A deterministic shuffle, so a failure is reproducible.
const shuffle = (list, seed) => {
  const out = [...list];
  let state = seed;
  for (let index = out.length - 1; index > 0; index -= 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    const pick = state % (index + 1);
    [out[index], out[pick]] = [out[pick], out[index]];
  }
  return out;
};

// --- 1. the ambiguous unindexed record --------------------------------------
await test('1. two indexed transfers plus one ambiguous unindexed record: 120 confirmed, 60 potential', () => {
  const rows = [
    leg({ sig: 'TX', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'TX', hop: 1, amount: 1, price: 60 }),
    {
      signature: 'TX', mint: SOL, symbol: 'SOL', amount: 1, price_usd: 60, value_usd: 60,
      confidence: 'exact', point_time: T0, source: 'coin_history', from_address: SUBJECT, to_address: A, block_time: T0,
    },
  ];
  const reconciled = reconcileRows(rows);
  assert.equal(reconciled.counts.stored, 3);
  assert.equal(reconciled.counts.unique, 2, 'the two indexed transfers are confirmed');
  assert.equal(reconciled.counts.unresolved, 1, 'the unindexed record is unresolved');
  assert.equal(reconciled.potential.length, 1, 'and preserved');
  assert.equal(reconciled.potential[0].associationVerified, false, 'its transfer association is unverified');
  assert.equal(reconciled.potential[0].value_usd, 60, 'its stored valuation is kept as evidence');

  const { totals } = totalsFor(rows);
  assert.equal(totals.grossUsd, 120, 'confirmed subject gross is 120');
  assert.equal(totals.unresolvedPotentialUsd, 60, 'unresolved potential value is 60');
  assert.equal(totals.unresolvedCount, 1);
  assert.equal(totals.transactionGrossUsd, 120, 'potential value is not transaction activity either');
  assert.equal(totals.pricedCount, 2, 'and it is not in the coverage denominator');

  const index = priceIndex(rows, SUBJECT);
  assert.equal(Object.keys(index.chips).length, 2, 'no price is attached to the unresolved record');
  assert.deepEqual(index.unresolvedLocators, ['TX:?']);
});

await test('2. multiple ambiguous historical records are each potential, never confirmed', () => {
  const rows = [
    leg({ sig: 'M', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'M', hop: 1, amount: 2, price: 60 }),
    leg({ sig: 'M', hop: null, amount: 1.5, price: 60 }),
    leg({ sig: 'M', hop: null, amount: 2.5, price: 60 }),
  ];
  const reconciled = reconcileRows(rows);
  assert.equal(reconciled.counts.unique, 2);
  assert.equal(reconciled.counts.unresolved, 2, 'both unmatched records stay unresolved');
  assert.equal(reconciled.potential.length, 2);
  const { totals } = totalsFor(rows);
  assert.equal(totals.grossUsd, 180, 'only the indexed transfers are confirmed');
  assert.equal(totals.unresolvedPotentialUsd, 240, 'the two stored valuations are disclosed as potential');
  assert.equal(totals.unresolvedCount, 2);
});

await test('3. contradicting valuations withhold the figure and preserve both records', () => {
  const rows = [leg({ sig: 'V', hop: 0, amount: 1, price: 60 }), leg({ sig: 'V', hop: 0, amount: 1, price: 99 })];
  const reconciled = reconcileRows(rows);
  assert.equal(reconciled.counts.unique, 0, 'the transfer is not counted with an unresolved value');
  assert.equal(reconciled.counts.valuationConflictLocators, 1);
  assert.equal(reconciled.counts.valuationConflictRows, 2);
  assert.equal(reconciled.valuationConflicts[0].rows.length, 2, 'both records are preserved');
  assert.deepEqual(
    reconciled.valuationConflicts[0].valuations.map(entry => entry.usd).sort((a, b) => a - b),
    [60, 99],
    'and both valuations are stated',
  );
  const { totals } = totalsFor(rows);
  assert.equal(totals.grossUsd, 0, 'no definitive value is claimed');
  assert.equal(totals.valuationConflictCount, 1);
  assert.equal(totals.valuationConflictLowUsd, 60);
  assert.equal(totals.valuationConflictHighUsd, 99);
  assert.equal(totals.transactionGrossUsd, 0, 'and the disputed value enters no total');
  const index = priceIndex(rows, SUBJECT);
  assert.equal(index.chips['V:0'], undefined, 'no chip is published for the disputed valuation');
  assert.deepEqual(index.valuationConflicts, ['V:0']);
});

await test('4. reversing the record order changes nothing', () => {
  const rows = [leg({ sig: 'V', hop: 0, amount: 1, price: 60 }), leg({ sig: 'V', hop: 0, amount: 1, price: 99 })];
  assert.deepEqual(fingerprint(rows), fingerprint([...rows].reverse()));
  const forward = resolveValuation(rows);
  const backward = resolveValuation([...rows].reverse());
  assert.equal(forward.state, 'conflict');
  assert.equal(backward.state, 'conflict');
  assert.equal(forward.chosen, null, 'neither valuation is selected');
  assert.equal(backward.chosen, null);
});

// --- 2. randomized ordering -------------------------------------------------
const DATASET = [
  // A legacy row and the same row with exact units: one transfer.
  leg({ sig: 'R1', hop: 0, amount: 1, price: 60 }),
  leg({ sig: 'R1', hop: 0, amount: 1, price: 60, units: '1000000000', decimals: 9 }),
  // An inbound leg of the same transaction, a different size, so no churn.
  leg({ sig: 'R1', hop: 1, amount: 0.5, price: 60, from: A, to: SUBJECT }),
  // A valuation conflict at one location.
  leg({ sig: 'R2', hop: 0, amount: 1, price: 60, to: B }),
  leg({ sig: 'R2', hop: 0, amount: 1, price: 99, to: B }),
  // An identity conflict at another location.
  leg({ sig: 'R3', hop: 0, amount: 2, price: 60, to: C }),
  leg({ sig: 'R3', hop: 0, amount: 2, price: 60, to: B }),
  // Two genuine identical indexed transfers plus one ambiguous unindexed record.
  leg({ sig: 'R5', hop: 0, amount: 0.4, price: 60 }),
  leg({ sig: 'R5', hop: 1, amount: 0.4, price: 60 }),
  leg({ sig: 'R5', hop: null, amount: 0.4, price: 60 }),
  // A round trip: the same size back within five seconds of the same transaction.
  leg({ sig: 'R6', hop: 0, amount: 1, price: 60, to: B, time: 1700100000 }),
  leg({ sig: 'R6', hop: 1, amount: 1, price: 60, from: B, to: SUBJECT, time: 1700100005 }),
  // Context: a transfer between two counterparties.
  leg({ sig: 'R7', hop: 0, amount: 0.7, price: 60, from: B, to: C }),
  // A transfer from the subject to itself.
  leg({ sig: 'R8', hop: 0, amount: 0.2, price: 60, from: SUBJECT, to: SUBJECT }),
  // An unpriced subject leg, so coverage has a denominator.
  leg({ sig: 'R9', hop: 0, amount: 0.1, price: 0, confidence: 'unpriced' }),
];

await test('5. 120 randomized orderings produce identical figures, classifications and conflicts', () => {
  const reference = fingerprint(DATASET);
  assert.equal(reference.valuationConflicts, 1, 'the fixture contains one valuation conflict');
  assert.equal(reference.identityConflicts, 2, 'and one identity conflict, both records preserved');
  assert.equal(reference.unresolved, 1, 'and one unresolved record');
  assert.ok(reference.churn.length >= 2, 'and one round trip');
  for (let seed = 1; seed <= 120; seed += 1) {
    const other = fingerprint(shuffle(DATASET, seed));
    assert.deepEqual(other, reference, `ordering ${seed} differs`);
  }
});

// --- 3. the valuation-conflict policy --------------------------------------
await test('6. conflicting unit prices are a valuation conflict, never an average', () => {
  const rows = [leg({ sig: 'P', hop: 0, amount: 2, price: 60 }), leg({ sig: 'P', hop: 0, amount: 2, price: 61 })];
  const reconciled = reconcileRows(rows);
  assert.equal(reconciled.counts.valuationConflictLocators, 1);
  const { totals } = totalsFor(rows);
  assert.equal(totals.grossUsd, 0, 'neither price is used and no mean is invented');
  assert.equal(totals.valuationConflictLowUsd, 120);
  assert.equal(totals.valuationConflictHighUsd, 122);
  assert.equal(reconcileRows([...rows].reverse()).counts.valuationConflictLocators, 1);
});

await test('7. a stored amount that contradicts its own unit price loses to the one that reconciles', () => {
  const consistent = leg({ sig: 'Q', hop: 0, amount: 1, price: 60 });
  const inconsistent = leg({ sig: 'Q', hop: 0, amount: 1, price: 60, value: 99 });
  for (const rows of [[consistent, inconsistent], [inconsistent, consistent]]) {
    const reconciled = reconcileRows(rows);
    assert.equal(reconciled.counts.valuationConflictLocators, 0, 'the evidence decides, so there is no conflict');
    assert.equal(reconciled.counts.unique, 1);
    assert.equal(reconciled.legs[0].value_usd, 60, 'the valuation that reproduces itself is kept');
    const { totals } = totalsFor(rows);
    assert.equal(totals.grossUsd, 60);
  }
});

await test('8. a more confident valuation wins, whichever order the records arrive in', () => {
  const exact = leg({ sig: 'C', hop: 0, amount: 1, price: 60, confidence: 'exact' });
  const nearest = leg({ sig: 'C', hop: 0, amount: 1, price: 99, confidence: 'nearest' });
  for (const rows of [[exact, nearest], [nearest, exact]]) {
    const reconciled = reconcileRows(rows);
    assert.equal(reconciled.counts.valuationConflictLocators, 0);
    assert.equal(reconciled.legs[0].confidence, 'exact');
    assert.equal(reconciled.legs[0].value_usd, 60);
  }
  // A point-in-time price also outranks an unpriced verdict on the same transfer.
  const unpriced = leg({ sig: 'C2', hop: 0, amount: 1, price: 0, confidence: 'unpriced' });
  const priced = leg({ sig: 'C2', hop: 0, amount: 1, price: 60 });
  assert.equal(reconcileRows([unpriced, priced]).legs[0].confidence, 'exact');
  assert.equal(reconcileRows([priced, unpriced]).legs[0].confidence, 'exact');
});

await test('9. conflicting exact-unit records: verified decimals decide, equal evidence withholds', () => {
  const verified = leg({ sig: 'E', hop: 0, amount: 1, price: 60, units: '1000000000', decimals: 9 });
  const asserted = leg({ sig: 'E', hop: 0, amount: 1, price: 99 });
  for (const rows of [[verified, asserted], [asserted, verified]]) {
    const reconciled = reconcileRows(rows);
    assert.equal(reconciled.counts.unique, 1);
    assert.equal(reconciled.legs[0].units, '1000000000', 'the record whose units verify its amount is kept');
    assert.equal(reconciled.legs[0].value_usd, 60);
  }
  const left = leg({ sig: 'E2', hop: 0, amount: 1, price: 60, units: '1000000000', decimals: 9 });
  const right = leg({ sig: 'E2', hop: 0, amount: 1, price: 99, units: '1000000000', decimals: 9 });
  for (const rows of [[left, right], [right, left]]) {
    assert.equal(reconcileRows(rows).counts.valuationConflictLocators, 1, 'equal evidence is a conflict');
  }
});

await test('10. the valuation arithmetic is checked within a documented tolerance', () => {
  assert.equal(VALUATION_TOLERANCE.relative, 0.005);
  assert.equal(VALUATION_TOLERANCE.absolute, 0.01);
  const stored = leg({ sig: 'A1', hop: 0, amount: 0.8, price: PRICE });
  assert.equal(valuationReconciles(stored), true, 'a stored six-decimal value reconciles with its price');
  assert.equal(valuationReconciles({ ...stored, value_usd: stored.value_usd * 1.1 }), false, 'a ten percent drift does not');
  assert.equal(valuationReconciles({ ...stored, value_usd: stored.value_usd + 0.004 }), true, 'a sub-cent rounding difference does');
  assert.equal(valuationReconciles({ ...stored, confidence: 'unpriced' }), null, 'an unpriced row has no arithmetic to check');
  assert.ok(valuationAuthority({ ...stored, value_usd: stored.value_usd * 1.1 }, stored) < 0, 'the reconciling record is more authoritative');
});

// --- 4. populations and consumers ------------------------------------------
await test('11. subject, third-party, self and potential populations reconcile with the transaction total', () => {
  const rows = [
    leg({ sig: 'G', hop: 0, amount: 1, price: 60, from: A, to: SUBJECT }),
    leg({ sig: 'G', hop: 1, amount: 0.5, price: 60 }),
    leg({ sig: 'G', hop: 2, amount: 2, price: 60, from: B, to: C }),
    leg({ sig: 'G', hop: 3, amount: 1, price: 60, from: SUBJECT, to: SUBJECT }),
    leg({ sig: 'G', hop: null, amount: 1, price: 60 }),
  ];
  const { totals } = totalsFor(rows);
  assert.equal(totals.subjectGrossUsd, 90, '60 in and 30 out');
  assert.equal(totals.thirdPartyUsd, 120);
  assert.equal(totals.selfUsd, 60);
  assert.equal(totals.transactionGrossUsd, 270, 'every confirmed priced leg once');
  assert.equal(
    totals.subjectGrossUsd + totals.thirdPartyUsd + totals.selfUsd,
    totals.transactionGrossUsd,
    'the confirmed populations add up',
  );
  assert.equal(totals.unresolvedPotentialUsd, 60, 'the unresolved record is outside both totals');
  assert.equal(totals.unresolvedCount, 1);
});

await test('12. coverage counts only confirmed, undisputed legs', () => {
  const rows = [
    leg({ sig: 'K', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'K', hop: 1, amount: 1, price: 0, confidence: 'unpriced' }),
    leg({ sig: 'K', hop: 2, amount: 1, price: 60 }),
    leg({ sig: 'K', hop: 2, amount: 1, price: 99 }),
    leg({ sig: 'K', hop: null, amount: 1, price: 60 }),
  ];
  const { totals } = totalsFor(rows);
  assert.equal(totals.pricedCount, 1, 'one confirmed priced leg');
  assert.equal(totals.unpricedCount, 1, 'one confirmed unpriced leg');
  assert.equal(totals.valuationConflictCount, 1, 'the disputed leg is not in the denominator');
  assert.equal(totals.unresolvedCount, 1, 'and neither is the unverified one');
  assert.equal(totals.stored, 5);
  assert.equal(totals.confirmedTransfers, 2);
  const coverage = totals.pricedCount / (totals.pricedCount + totals.unpricedCount);
  assert.equal(coverage, 0.5, 'coverage states the confirmed population only');
});

await test('13. the confirmed population sizes the network, and the withheld ones do not', () => {
  const rows = [
    leg({ sig: 'N', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'N', hop: 1, amount: 1, price: 60 }),
    leg({ sig: 'N', hop: null, amount: 1, price: 60 }),
    leg({ sig: 'N2', hop: 0, amount: 1, price: 60, to: B }),
    leg({ sig: 'N2', hop: 0, amount: 1, price: 99, to: B }),
  ];
  const index = priceIndex(rows, SUBJECT);
  assert.equal(index.edgeTotals[`out:${A}`].usd, 120, 'the potential duplicate never becomes network value');
  assert.equal(index.edgeTotals[`out:${B}`], undefined, 'nor does a disputed valuation');
  const flow = buildMoneyFlow(rows, { wallet: SUBJECT });
  const edge = flow.edges.find(item => item.target === A);
  assert.equal(edge.usd, 120);
  assert.equal(flow.edges.some(item => item.target === B), false);
});

await test('14. the CSV states confirmed totals and discloses the withheld populations', () => {
  const rows = [
    leg({ sig: 'X', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'X', hop: 1, amount: 1, price: 60 }),
    leg({ sig: 'X', hop: null, amount: 1, price: 60 }),
    leg({ sig: 'X2', hop: 0, amount: 2, price: 60, to: B }),
    leg({ sig: 'X2', hop: 0, amount: 2, price: 99, to: B }),
  ];
  const prepared = prepareRows(rows, SUBJECT, () => false);
  const totals = totalsOf(prepared.rows, prepared.churn, prepared.reconcile, prepared);
  const final = { usd: 0, bridgesUsd: 0, bridgeCount: 0, exchangesUsd: 0, exchangeCount: 0, counterpartiesUsd: 0, notTracedUsd: 0, notTracedCount: 0 };
  const { csv } = buildPricedCsv({
    rows: prepared.rows, churn: prepared.churn, churnInfo: prepared.churnInfo, totals, final, reconcile: prepared.reconcile,
  });
  const parsed = parsePricedCsv(csv);
  const value = text => (text === '' ? 0 : Number(text));
  const fileTotal = parsed.rows.reduce((sum, row) => sum + value(row.value_usd), 0);
  assert.equal(parsed.rows.length, 2, 'only the confirmed transfers are lines');
  assert.equal(round2(fileTotal), Number(parsed.summary.subject_gross_incl_churn_usd), 'the lines add up to confirmed subject gross');
  assert.equal(parsed.summary.row_population, 'confirmed');
  assert.equal(Number(parsed.summary.confirmed_transfers), 2);
  assert.equal(Number(parsed.summary.unresolved_potential_legs), 1);
  assert.equal(Number(parsed.summary.unresolved_potential_usd), 60);
  assert.equal(Number(parsed.summary.valuation_conflict_legs), 1);
  assert.equal(Number(parsed.summary.valuation_conflict_low_usd), 120);
  assert.equal(Number(parsed.summary.valuation_conflict_high_usd), 198);
  assert.equal(Number(parsed.summary.stored_records), 5);
});

await test('15. reopening a historical investigation reconciles without repricing', () => {
  // A saved trace in the older shape: no units, no chain, no identity field.
  const rows = [
    leg({ sig: 'H', hop: 0, amount: 0.8 }),
    leg({ sig: 'H', hop: 1, amount: 0.8 }),
    leg({ sig: 'H', hop: 2, amount: 0.00148844 }),
    leg({ sig: 'H', hop: 3, amount: 0.5, from: A, to: SUBJECT, time: T0 + 1 }),
    leg({ sig: 'H', hop: null, amount: 0.8 }),
  ];
  for (const row of rows) {
    assert.equal('units' in row, false);
    assert.equal('chain' in row, false);
  }
  // The stored blob claims a figure the records no longer support.
  const stored = { totalUsd: 475.8, pricedCount: 30, unpricedCount: 0, tracePages: 2, pricedAt: '2026-12-16T17:30:25.889Z', perWallet: [{ address: 'old', usd: 475.8, count: 30 }] };
  const analytics = buildValueAnalytics({ rows, wallet: SUBJECT });
  const prepared = prepareRows(rows, SUBJECT, () => false);
  const counterparties = summarizeCounterparties(prepared.rows, SUBJECT, { churn: prepared.churn });
  const summary = reconcileSummary(stored, analytics, [...counterparties.byAddress.values()]);
  assert.equal(summary.totalUsd, analytics.totals.grossUsd, 'the stored figure cannot override the reconciled one');
  assert.notEqual(summary.totalUsd, 475.8);
  assert.equal(summary.source, 'reconciled');
  assert.equal(summary.tracePages, 2, 'what only the stored blob knows is kept');
  assert.equal(summary.unresolvedLegs, 1, 'and the withheld population is stated');
  assert.equal(summary.perWallet.every(entry => entry.address !== 'old'), true, 'the stored per-wallet list is replaced');
  // Reading twice is stable: no pricing call, no drift.
  assert.deepEqual(buildValueAnalytics({ rows, wallet: SUBJECT }).totals, analytics.totals);
  assert.deepEqual(
    reconcileSummary(stored, buildValueAnalytics({ rows, wallet: SUBJECT }), [...counterparties.byAddress.values()]),
    summary,
  );
  // A summary without analytics is returned as it was, never invented.
  assert.deepEqual(reconcileSummary(stored, null), stored);
});

await test('16. a self-transfer is transaction activity, never subject value', () => {
  const self = leg({ sig: 'S', hop: 0, amount: 1, price: 60, from: SUBJECT, to: SUBJECT });
  const { totals } = totalsFor([self]);
  assert.equal(totals.selfCount, 1);
  assert.equal(totals.selfUsd, 60);
  assert.equal(totals.subjectGrossUsd, 0, 'it moves no value between parties');
  assert.equal(totals.transactionGrossUsd, 60, 'but it is observed activity');
  const { byAddress, scope } = summarizeCounterparties([self], SUBJECT, { churn: new Set() });
  assert.equal(byAddress.size, 0, 'and it names no counterparty');
  assert.equal(scope.selfExcluded, 1);
});

await test('17. a confirmed transfer count never hides a withheld one', () => {
  const rows = [
    leg({ sig: 'T', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'T2', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'T2', hop: 0, amount: 1, price: 99 }),
    leg({ sig: 'T3', hop: null, amount: 1, price: 60 }),
    leg({ sig: 'T4', hop: 0, amount: 1, price: 60 }),
    leg({ sig: 'T4', hop: 0, amount: 2, price: 60 }),
  ];
  const reconciled = reconcileRows(rows);
  assert.equal(reconciled.counts.stored, 6);
  assert.equal(reconciled.counts.unique, 1, 'one confirmed transfer');
  assert.equal(reconciled.counts.transfers, 2, 'one confirmed plus one identity-confirmed with a disputed value');
  assert.equal(
    reconciled.counts.unique + reconciled.counts.valuationConflictLocators,
    reconciled.counts.transfers,
    'the two populations are stated separately and add up',
  );
  assert.equal(reconciled.counts.unresolved, 1);
  assert.equal(reconciled.counts.conflictLocators, 1);
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);