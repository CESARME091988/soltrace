// Executable checks for the Phase 2.1 repairs. Run with: node tests/phase21.test.mjs
// The modules under test are ESM with the app's "@/..." alias, so they are
// bundled with esbuild (already a dependency of the build) and then imported.
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

const entry = `
export * from '@/lib/transfer-amount';
export * from '@/lib/transfer-select';
export * from '@/lib/grid-lifecycle';
export * from '@/lib/live-narration';
export { buildBriefing } from '@/lib/trace-briefing';
export { formatUnits } from '@/components/Amount';
`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const transfer = (over = {}) => ({ a: 'A', b: 'B', token: 'SOL', units: '1500000000', decimals: 9, ...over });
const row = (transfers, over = {}) => ({ sig: 'SIG1', time: 1700000000, failed: false, transfers, ...over });

function briefingInput(over = {}) {
  return {
    view: { pages: 2, budget: 200, remaining: 0, rows: [row([transfer()])], root: 'A' },
    findings: { peers: new Map([['B', { in: [transfer()], out: [] }]]) },
    entries: [{ ...transfer(), counterparty: 'B', inbound: true, time: 1700000000 }],
    largest: { ...transfer(), counterparty: 'B', inbound: true, time: 1700000000, usd: 12 },
    deposits: [], bridged: [], priced: null, poisoned: { attempts: [] },
    labelFor: () => null, range: { first: 1700000000, last: 1700000000, activeDays: 1 },
    zone: 'utc', partial: false, concentration: null,
    ...over,
  };
}

// --- Priority 1: the crash -------------------------------------------------
await test('formatUnits still rejects a broken amount (validation not weakened)', () => {
  assert.throws(() => mod.formatUnits(undefined, 9), RangeError);
  assert.throws(() => mod.formatUnits('1.5', 9), RangeError);
  assert.throws(() => mod.formatUnits('1000', 400), RangeError);
});

await test('amountText: native SOL, USDC, huge integers, missing metadata', () => {
  assert.equal(mod.amountText(transfer()), '1.5 SOL');
  assert.equal(mod.amountText(transfer({ token: 'USDC', units: '2500000', decimals: 6 })), '2.5 USDC');
  assert.equal(mod.amountText(transfer({ units: '123456789012345678901234567890', decimals: 9 })), '123,456,789,012,345,678,901.23456789 SOL');
  assert.equal(mod.amountText(transfer({ units: undefined })), 'Amount unavailable');
  assert.equal(mod.amountText(transfer({ decimals: undefined })), 'Amount unavailable');
  assert.equal(mod.amountText(transfer({ units: 1.5 })), 'Amount unavailable');
  assert.equal(mod.amountText(undefined), 'Amount unavailable');
});

await test('buildBriefing survives an array passed as largest (the reported crash)', () => {
  const input = briefingInput();
  input.largest = [input.largest];
  const briefing = mod.buildBriefing(input);
  const text = JSON.stringify(briefing);
  assert.match(text, /largest single movement/i, 'largest movement claim is kept');
  assert.ok(text.includes('1.5 SOL'), 'amount rendered from the first transfer');
});

await test('buildBriefing with a single transfer object as largest', () => {
  const briefing = mod.buildBriefing(briefingInput());
  assert.ok(JSON.stringify(briefing).includes('1.5 SOL'));
});

await test('buildBriefing with empty transfer arrays', () => {
  const briefing = mod.buildBriefing(briefingInput({
    view: { pages: 0, budget: 0, remaining: 0, rows: [], root: 'A' },
    findings: { peers: new Map() }, entries: [], largest: null, range: null,
  }));
  // The brief is a headline, three sentences and two next steps, not sections.
  assert.equal(typeof briefing.headline, 'string');
  assert.ok(briefing.summary.length > 0);
  assert.ok(Array.isArray(briefing.next));
  assert.ok(JSON.stringify(briefing).includes('cannot say where'));
});

await test('buildBriefing with incomplete transfer metadata prints Amount unavailable', () => {
  const broken = { ...transfer(), units: undefined };
  const briefing = mod.buildBriefing(briefingInput({
    entries: [{ ...broken, counterparty: 'B', inbound: true, time: 1700000000 }],
    largest: { ...broken, counterparty: 'B', inbound: true, time: 1700000000 },
  }));
  const text = JSON.stringify(briefing);
  assert.ok(text.includes('Amount unavailable'));
  assert.ok(!text.includes('NaN'));
  assert.ok(!text.includes('undefined SOL'));
});

// --- Priority 2: the grid lifecycle ---------------------------------------
await test('introFor: new run plays the cinematic once', () => {
  assert.equal(mod.introFor({ fresh: true, pages: 0, busy: false }), 'cinematic');
});
await test('introFor: reopened completed investigation never replays it', () => {
  assert.equal(mod.introFor({ fresh: true, pages: 40, busy: false }), 'none');
  assert.equal(mod.introFor({ fresh: false, pages: 40, busy: false }), 'none');
});
await test('introFor: a resumed run gets the reconnection sequence', () => {
  assert.equal(mod.introFor({ fresh: false, pages: 40, busy: true }), 'reconnect');
});
await test('introFor: saved route with no pages is not a cinematic by itself', () => {
  assert.equal(mod.introFor({ fresh: false, pages: 0, busy: false }), 'none');
});

// --- Priority 6: narration synchronisation --------------------------------
await test('liveStats is always the current count, never bucketed', () => {
  assert.equal(mod.liveStats({ pages: 2, txns: 200, peers: 14, queued: 6, budget: 200 }), '2 pages read · 200 transactions · 14 counterparties · 6 wallets queued · 200-page ceiling');
  assert.equal(mod.liveStats({ pages: 1 }), '1 page read');
  assert.equal(mod.liveStats({}), null);
});
await test('milestones do not repeat', () => {
  const seen = new Set();
  const state = { bridges: 1, deposits: 0, priced: null, enrichmentDone: false, assets: 1 };
  // The hook records the returned key before the next render, so the test does too.
  const first = mod.milestoneFor(state, seen);
  assert.ok(first);
  seen.add(first.key);
  assert.equal(mod.milestoneFor(state, seen), null);
});
await test('a completion announcement never blocks pricing or enrichment', () => {
  const seen = new Set();
  const complete = { complete: true, pages: 3, txns: 9, bridges: 1, assets: 1 };
  const first = mod.milestoneFor(complete, seen);
  assert.ok(first.text.startsWith('Capture complete'));
  seen.add(first.key);
  const priced = { ...complete, priced: { pricedCount: 4, unpricedCount: 2 } };
  const second = mod.milestoneFor(priced, seen);
  assert.ok(second.text.includes('Historical pricing covers 4 transfers'));
  seen.add(second.key);
  const enriched = { ...priced, enrichmentDone: true };
  const third = mod.milestoneFor(enriched, seen);
  assert.ok(third.text.includes('Destination lookups'));
});
await test('phase milestones separate a new read from a reconnection', () => {
  assert.equal(mod.phaseMilestone({ busy: true, pages: 0, wasBusy: false }).key, 'start');
  assert.equal(mod.phaseMilestone({ busy: true, pages: 12, wasBusy: false }).key, 'resumed:12');
  assert.equal(mod.phaseMilestone({ busy: true, pages: 12, wasBusy: true }), null);
});

// --- Priority 7: transaction accuracy -------------------------------------
const multi = row([
  transfer({ a: 'A', b: 'X', units: '1000000000' }),
  transfer({ a: 'A', b: 'X', units: '1000000000' }),
  transfer({ a: 'X', b: 'A', units: '1000000000' }),
]);

await test('selectTransfer picks the leg by its original index', () => {
  const first = mod.selectTransfer(multi, { signature: 'SIG1', legIndex: 0 });
  const third = mod.selectTransfer(multi, { signature: 'SIG1', legIndex: 2 });
  assert.equal(first.leg.index, 0);
  assert.equal(third.leg.index, 2);
  assert.equal(third.leg.to, 'A');
});
await test('selectTransfer never falls back to the first leg', () => {
  const missing = mod.selectTransfer(multi, { signature: 'SIG1', legIndex: 9 });
  assert.equal(missing.leg, null);
  assert.equal(missing.ambiguous, true);
});
await test('selectTransfer reports ambiguity instead of guessing', () => {
  const identical = mod.selectTransfer(multi, { signature: 'SIG1', from: 'A', to: 'X', units: '1000000000', token: 'SOL' });
  assert.equal(identical.leg, null);
  assert.equal(identical.ambiguous, true);
});
await test('legsOf normalises retrieved a/b endpoints to from/to', () => {
  const legs = mod.legsOf(multi);
  assert.deepEqual(legs.map(leg => [leg.index, leg.from, leg.to]), [[0, 'A', 'X'], [1, 'A', 'X'], [2, 'X', 'A']]);
  assert.equal(legs[0].id, 'SIG1:0');
  assert.equal(legs[0].units, '1000000000');
  assert.equal(legs[0].decimals, 9);
  assert.equal(legs[0].token, 'SOL');
});

await test('legsOf keeps an already-normalised leg intact', () => {
  const [leg] = mod.legsOf(row([{ from: 'P', to: 'Q', token: 'USDC', units: '2500000', decimals: 6 }]));
  assert.equal(leg.from, 'P');
  assert.equal(leg.to, 'Q');
});

await test('selectTransfer resolves a single-leg transaction without an index', () => {
  const single = mod.selectTransfer(row([transfer()]), { signature: 'SIG1' });
  assert.equal(single.leg.index, 0);
  assert.equal(single.ambiguous, false);
});

// --- Wiring assertions (the source must use the repaired paths) -----------
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
await test('TraceReport passes the first transfer to buildBriefing', () => {
  assert.match(read('src/components/trace/TraceReport.jsx'), /largest: largest\[0\] \?\? null/);
});
await test('TraceRun derives the introduction from introFor, not from saved', () => {
  const source = read('src/components/trace/TraceRun.jsx');
  assert.match(source, /introFor/);
  assert.doesNotMatch(source, /useState\(saved\);\s*\n\s*const ref/);
});
await test('the lookup entity canvas is sized by its container', () => {
  const css = read('src/components/home/stage.css');
  assert.match(css, /\.tr-lookup-entity canvas\s*\{[^}]*width:\s*100%/);
  assert.match(css, /\.tr-lookup-entity canvas\s*\{[^}]*height:\s*100%/);
});

let failed = 0;
for (const [ok, name, message] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n        ${message}`}`);
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);