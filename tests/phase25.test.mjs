// Executable checks for Phase 2.5, checkpoint A.
//
// Two things are verified here:
//   1. the final financial safeguard: a historical counterparty array is only a
//      pricing run together with a compatible valuation scope, and the language
//      around the priced figures stays evidence-bounded;
//   2. the entity behaviour system: one shared table drives every surface, the
//      states are complete, and motion respects the reader's preferences.
// Run with: node tests/phase25.test.mjs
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

const entry = `export * from '@/lib/overview-model';
export * from '@/lib/counterparty-scope';
export * from '@/lib/entity-state';`;

const bundled = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const mod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const { counterpartyRanking, historicalScope, ENTITY_STATES, ENTITY_TONES, entityState, entityMotion, stateFromRun, REDUCED_MOTION_STATE } = mod;

const results = [];
async function test(name, run) {
  try { await run(); results.push([true, name]); }
  catch (error) { results.push([false, name, error.message]); }
}

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const noLabels = () => null;

const entryOf = (counterparty, inbound, usd, time = 100) => ({
  counterparty, inbound, usd, token: 'USDC', units: '1000000', decimals: 6, time,
  signature: `sig-${counterparty}-${time}-${inbound ? 'in' : 'out'}`,
});

// The shape the pricing engine stores per counterparty, as the payload carries it.
const pricedPeer = (address, inUsd, outUsd, pricedIn, pricedOut, unpricedIn = 0, unpricedOut = 0) => ({
  address, inUsd, outUsd, pricedIn, pricedOut, unpricedIn, unpricedOut,
});
const scopeOf = (overrides = {}) => ({ basis: 'historical', priced: 1, unpriced: 0, count: 1, denominator: 10, ...overrides });

// --- 1. the valuation scope is required ------------------------------------
await test('1. a populated array without a scope is not a pricing run', () => {
  const ranked = counterpartyRanking({
    entries: [entryOf('A', false, 100)],
    labelFor: noLabels,
    priced: [pricedPeer('A', 0, 10, 0, 1)],
    scope: null,
  });
  assert.equal(ranked.scope.rejected, true, 'the array is refused');
  assert.notEqual(ranked.scope.basis, 'historical', 'no historical basis is claimed');
  assert.notEqual(ranked.scope.state, 'historical');
  assert.equal(ranked.rows[0].usd, 100, 'the dollar figure comes from the evidence, not the refused array');
});

await test('2. an incompatible scope is rejected as well', () => {
  const estimate = counterpartyRanking({
    entries: [entryOf('A', false, 100)],
    priced: [pricedPeer('A', 0, 10, 0, 1)],
    scope: { ...scopeOf(), basis: 'estimate' },
  });
  assert.equal(estimate.scope.rejected, true);
  assert.equal(estimate.scope.basis, 'estimate');
  const empty = counterpartyRanking({ entries: [entryOf('A', false, 100)], priced: [pricedPeer('A', 0, 10, 0, 1)], scope: {} });
  assert.equal(empty.scope.rejected, true, 'an empty scope object is not a scope');
});

await test('3. a scope that cannot describe the array is rejected', () => {
  const two = [pricedPeer('A', 0, 10, 0, 1), pricedPeer('B', 0, 5, 0, 1)];
  const short = counterpartyRanking({ entries: [entryOf('A', false, 10), entryOf('B', false, 5)], priced: two, scope: scopeOf({ count: 1 }) });
  assert.equal(short.scope.rejected, true, 'two addresses cannot come from a one-leg scope');
  const pricedTooHigh = counterpartyRanking({ entries: [entryOf('A', false, 10), entryOf('B', false, 5)], priced: two, scope: scopeOf({ count: 2, priced: 5 }) });
  assert.equal(pricedTooHigh.scope.rejected, true, 'priced legs cannot exceed the legs counted');
  assert.equal(historicalScope(scopeOf(), 1)?.basis, 'historical');
  assert.equal(historicalScope(null), null);
});

await test('4. a compatible scope restores the historical basis', () => {
  const ranked = counterpartyRanking({
    entries: [entryOf('A', false, 9999)],
    priced: [pricedPeer('A', 0, 10, 0, 1)],
    scope: scopeOf(),
  });
  assert.equal(ranked.scope.rejected, false);
  assert.equal(ranked.scope.basis, 'historical');
  assert.equal(ranked.rows[0].usd, 10, 'the stored price point wins over the estimate');
  assert.equal(ranked.scope.state, 'historical');
});

await test('5. an all-unpriced run stays unpriced and claims no share', () => {
  const ranked = counterpartyRanking({
    entries: [entryOf('A', false, null), entryOf('B', true, null)],
    priced: [pricedPeer('A', 0, 0, 0, 0, 0, 1), pricedPeer('B', 0, 0, 0, 0, 1, 0)],
    scope: scopeOf({ priced: 0, unpriced: 2, count: 2, denominator: 0 }),
  });
  assert.equal(ranked.scope.rejected, false);
  assert.equal(ranked.scope.state, 'unpriced');
  assert.equal(ranked.scope.denominator, 0);
  assert.ok(ranked.rows.every(row => row.share === null), 'nothing is printed as a share');
  assert.ok(ranked.rows.every(row => row.valued === false), 'and nothing is printed as $0');
});

await test('6. the report passes the scope it was given', () => {
  const report = read('src/components/trace/TraceReport.jsx');
  assert.match(report, /scope: priced\?\.counterpartyScope \?\? null/);
  assert.match(report, /counterpartyRanking\(\{/);
});

// --- 2. one entity behaviour table -----------------------------------------
const REQUIRED_STATES = ['idle', 'attentive', 'listening', 'processing', 'discovery', 'explaining', 'focusing', 'waiting', 'paused', 'complete', 'error'];
const MOTION_KEYS = ['breath', 'spin', 'converge', 'speed', 'glow', 'wave', 'tone'];

await test('7. every state the experience needs exists and is fully described', () => {
  for (const state of REQUIRED_STATES) {
    const motion = ENTITY_STATES[state];
    assert.ok(motion, `${state} is defined`);
    for (const key of MOTION_KEYS) assert.equal(typeof motion[key], typeof motion[key] === 'string' ? 'string' : 'number', `${state}.${key} exists`);
    assert.ok(ENTITY_TONES[motion.tone], `${state} names a palette tone`);
  }
  assert.equal(Object.keys(ENTITY_STATES).length, REQUIRED_STATES.length, 'no undeclared state is rendered');
});

await test('8. precedence is stable when several states apply at once', () => {
  assert.equal(entityState({ error: true, processing: true, listening: true }), 'error');
  assert.equal(entityState({ paused: true, waiting: true, processing: true }), 'paused');
  assert.equal(entityState({ waiting: true, processing: true }), 'waiting');
  assert.equal(entityState({ processing: true, discovery: true }), 'processing');
  assert.equal(entityState({ discovery: true, listening: true }), 'discovery');
  assert.equal(entityState({ listening: true, focusing: true }), 'listening');
  assert.equal(entityState({ focusing: true, complete: true }), 'focusing');
  assert.equal(entityState({ complete: true, attentive: true }), 'complete');
  assert.equal(entityState({}), 'idle');
  assert.equal(entityMotion('not-a-state'), ENTITY_STATES.idle);
});

await test('9. a run never claims completion while retrieval is running', () => {
  assert.equal(stateFromRun({ busy: true, complete: true }), 'processing');
  assert.equal(stateFromRun({ busy: true, wait: true }), 'waiting');
  assert.equal(stateFromRun({ busy: true, stopped: true }), 'processing', 'a stop during a request is still work in flight');
  assert.equal(stateFromRun({ stopped: true }), 'paused');
  assert.equal(stateFromRun({ complete: true }), 'complete');
  assert.equal(stateFromRun({ error: true, busy: true }), 'error');
  assert.equal(stateFromRun({}), 'idle');
});

await test('10. reduced motion removes movement but keeps the state readable', () => {
  for (const key of ['breath', 'spin', 'converge', 'speed', 'wave']) assert.equal(REDUCED_MOTION_STATE[key], 0, `${key} holds still`);
  assert.ok(REDUCED_MOTION_STATE.glow > 0, 'the state is still legible');
  assert.ok(ENTITY_TONES[REDUCED_MOTION_STATE.tone]);
});

// --- 3. the renderer honours the contract ----------------------------------
const renderer = read('src/lib/trace-entity.js');

await test('11. the renderer reads the shared table and the motion preference', () => {
  assert.match(renderer, /entityMotion\(state\)/);
  assert.match(renderer, /REDUCED_MOTION_STATE/);
  assert.match(renderer, /prefers-reduced-motion/);
  assert.match(renderer, /setState\(next\)/);
  assert.match(renderer, /pulse\(\) \{ flash = 1; \}/);
  assert.doesNotMatch(renderer, /ENTITY_STATES\b/, 'the renderer never hard-codes its own table');
});

await test('12. the renderer stays cheap and never invents data', () => {
  assert.match(renderer, /Math\.min\(2, window\.devicePixelRatio/);
  assert.match(renderer, /document\.hidden/);
  assert.match(renderer, /IntersectionObserver/);
  assert.match(renderer, /cancelAnimationFrame/);
  assert.match(renderer, /ResizeObserver/);
  assert.doesNotMatch(renderer, /fetch\(|XMLHttpRequest|base44/, 'the entity requests nothing');
  assert.match(renderer, /Decorative only/, 'the entity says what it is');
  assert.doesNotMatch(renderer, /props\.|state\.rows|findings|usd/i, 'the geometry encodes no evidence');
});

await test('13. every surface mounts the entity through the shared hook', () => {
  const hook = read('src/hooks/useTraceEntity.js');
  assert.match(hook, /createEntity\(canvasRef\.current\)/);
  assert.match(hook, /controller\?\.destroy\(\)/);
  assert.match(hook, /setState\(state\)/);
  for (const file of ['src/components/home/TraceStage.jsx', 'src/routes/trace.jsx', 'src/components/trace/workspace/TraceIntelligencePanel.jsx']) {
    const source = read(file);
    assert.match(source, /useTraceEntity\(/, `${file} uses the shared hook`);
    assert.doesNotMatch(source, /mountTraceEntity\(/, `${file} no longer mounts its own`);
  }
  const panel = read('src/components/trace/workspace/TraceIntelligencePanel.jsx');
  assert.match(panel, /guide \? 'listening' : explain \? 'explaining' : selected\?\.address \? 'focusing' : 'idle'/);
  assert.match(panel, /entity\.current\?\.pulse\(\)/);
});

// --- 4. evidence-bounded language ------------------------------------------
const metrics = read('src/lib/financial-metrics.js');
const movedCard = read('src/components/trace/ValueMovedCard.jsx');
const shareCard = read('src/components/trace/ValueShareCard.jsx');

await test('14. the dictionary states scope and heuristic limits', () => {
  assert.doesNotMatch(metrics, /never came back/i);
  assert.match(metrics, /no corresponding return was observed/i);
  // The round-trip figure states its own basis and its own limit: a match of size
  // and timing is a heuristic, never proof of a flash loan.
  assert.match(metrics, /A match of size and timing is not proof/i);
  assert.match(metrics, /only a recorded flash instruction raises a match to verified flash-loan activity/i);
  assert.match(metrics, /label: 'Suspected round trips'/);
  assert.match(metrics, /Observed priced outflows exceeded observed priced inflows/i);
  assert.match(metrics, /counterparties for which no further movement was retrieved/i);
});

await test('15. the priced surfaces carry the same bounded language', () => {
  assert.doesNotMatch(movedCard, /never came back/i);
  assert.doesNotMatch(movedCard, /the same funds cycling/i);
  assert.match(movedCard, /no further movement was retrieved/i, 'a non-return is stated as an observation');
  assert.match(movedCard, /disclosed rather than counted as exits/i, 'and disclosed, never counted as an exit');
  assert.match(movedCard, /each observed leg once/i);
  assert.doesNotMatch(shareCard, /same funds/i);
  assert.match(shareCard, /No matching return movement observed/);
});

await test('16. no provider or network dependency is introduced', () => {
  for (const file of ['src/lib/entity-state.js', 'src/lib/trace-entity.js', 'src/hooks/useTraceEntity.js']) {
    const source = read(file);
    assert.doesNotMatch(source, /openai|anthropic|gemini|base44|fetch\(/i, `${file} stays deterministic`);
  }
});

// --- results ---------------------------------------------------------------
let failed = 0;
for (const [ok, name, message] of results) {
  if (ok) console.log(`PASS  ${name}`);
  else { failed += 1; console.log(`FAIL  ${name}\n      ${message}`); }
}
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);