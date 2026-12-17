// Phase 2.5D.3.3.2.1: navigation payloads, one stable movement basis, one
// authoritative network counter line.
//
// The component modules are bundled and exercised through the same functions
// they call at runtime. There is no DOM harness in this project, so "executable"
// here means the real dispatch and filter functions run against a captured
// global window, not a rendered tree.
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

const entry = `export * from '@/lib/workspace-focus'; export * from '@/lib/money-flow-explorer';`;
const built = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const focus = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) { this.type = type; this.detail = init?.detail; }
  };
}

const WALLET = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

function captureWindow() {
  const events = [];
  globalThis.window = { dispatchEvent: event => { events.push(event); return true; } };
  return events;
}

test('Open in Network opens the network module and focuses the selected wallet', () => {
  const events = captureWindow();
  focus.clearWalletFocus();
  assert.equal(focus.openModuleForWallet(WALLET, 'network', { reportFocus: true }), true);
  const open = events.find(event => event.type === 'soltrace:open-module');
  assert.equal(open?.detail?.module, 'network', 'the workspace resolves the module by name');
  const guide = events.find(event => event.type === 'soltrace:trace-guide');
  assert.equal(guide?.detail?.type, 'wallet');
  assert.equal(guide?.detail?.address, WALLET, 'the report receives the address it focuses');
  assert.deepEqual(focus.takeWalletFocus(), { address: WALLET, module: 'network' },
    'the focus request survives until the module mounts');
  assert.equal(focus.takeWalletFocus(), null, 'and is consumed on read');
});

test('Open Timeline opens the timeline and filters it to the selected wallet', () => {
  const events = captureWindow();
  focus.clearWalletFocus();
  assert.equal(focus.openModuleForWallet(WALLET, 'timeline'), true);
  const open = events.find(event => event.type === 'soltrace:open-module');
  assert.equal(open?.detail?.module, 'timeline');
  assert.equal(events.some(event => event.type === 'soltrace:trace-guide'), false,
    'the timeline navigation does not also move the report');
  assert.deepEqual(focus.takeWalletFocus(), { address: WALLET, module: 'timeline' });
});

test('no selected wallet dispatches nothing at all', () => {
  const events = captureWindow();
  focus.clearWalletFocus();
  assert.equal(focus.openModuleForWallet(null, 'network', { reportFocus: true }), false);
  assert.equal(events.length, 0);
  assert.equal(focus.takeWalletFocus(), null);
});

// The module's basis and the map's round-trip filter are one setting. This
// replays the contract between them: the module applies its basis through
// withBasis, the map reports only a change the reader made, and nothing the
// basis itself does is reported back.
const settle = (state, times = 12) => {
  let { basis, filters } = state;
  for (let step = 0; step < times; step += 1) {
    const next = focus.withBasis(filters, basis === 'all');
    const intent = focus.churnIntent(filters, next);
    if (intent != null) basis = intent ? 'all' : 'churn-free';
    filters = next;
  }
  return { basis, filters };
};

test('one selection produces one stable basis in both directions', () => {
  const start = { basis: 'churn-free', filters: focus.initialFilters({ includeChurn: false }) };
  const toAll = settle({ ...start, basis: 'all' });
  assert.equal(toAll.basis, 'all', 'the reader\'s choice survives every later render');
  assert.equal(toAll.filters.churn, true, 'and the map draws that same population');
  const toNone = settle({ ...toAll, basis: 'churn-free' });
  assert.equal(toNone.basis, 'churn-free');
  assert.equal(toNone.filters.churn, false);
});

test('the toolbar toggle reports one intent, and settling reports none', () => {
  const filters = focus.initialFilters({ includeChurn: false });
  assert.equal(focus.churnIntent(filters, { ...filters, churn: true }), true, 'a reader change is reported');
  assert.equal(focus.churnIntent(filters, filters), null, 'an unchanged filter reports nothing');
  const applied = focus.withBasis(filters, true);
  assert.notEqual(applied, filters, 'the basis is applied as a filter change');
  // The basis is applied by the effect, which never asks for an intent: the
  // settle loop is the proof that no render reports it back to the module.
  assert.equal(settle({ basis: 'all', filters }).basis, 'all');
});

test('changing tabs and returning to Overview leaves the basis unchanged', () => {
  let state = { basis: 'all', filters: focus.withBasis(focus.initialFilters({ includeChurn: false }), true) };
  for (let tab = 0; tab < 8; tab += 1) state = settle(state, 1);
  assert.equal(state.basis, 'all');
  assert.equal(state.filters.churn, true);
});

test('the network counter line is rendered once, with the canonical split', () => {
  const source = fs.readFileSync('src/components/trace/network/NetworkStage.jsx', 'utf8');
  assert.equal((source.match(/\{counts\.displayed\}<\/b> displayed/g) ?? []).length, 1,
    'the canonical displayed counter is rendered exactly once');
  assert.equal((source.match(/\{view\.counts\.displayed\}<\/b> displayed/g) ?? []).length, 1,
    'the fallback is kept, and only on its own path');
  assert.equal(/beyond the wallet limit/.test(source), false, 'the superseded wording is gone');
  assert.equal(/outside the wallet limit/.test(source), true);
  assert.equal(/separate context node/.test(source), true);
  assert.equal(/plus \{counts\.context\} bridge/.test(source), false, 'the duplicate context disclosure is gone');
});