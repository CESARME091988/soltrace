// Checkpoint 2.5D.2.2 — the page budget at the boundary.
//
// The BINANCE TEST run was reported as spending pages after its budget was
// reached. The record itself is no longer in the database (it was removed with
// the crash cleanup), so the case is reproduced here against the production
// guard: a budget reached in the middle of a batch, resumed repeatedly, must
// never start another retrieval.
// Run with: node --test src/tests/phase25d22-budget.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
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
  },
};

const bundled = await build({
  stdin: { contents: `export * from '@/lib/investigation-progress';`, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const { newTraceJob, canRetrieve, applyTracePage, budgetOf, replayInvestigation } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

const WALLET = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const page = (index, next = '') => ({
  address: WALLET,
  index,
  before: '',
  next,
  rows: [{ sig: `sig-${index}`, time: 1000 + index, transfers: [] }],
});

// One page of retrieval, exactly as the hook runs it: the guard is asked before
// the page is requested, never after.
const step = job => {
  if (!canRetrieve(job)) return false;
  applyTracePage(job, page(job.pages, `cursor-${job.pages + 1}`));
  return true;
};

await test('a budget reached mid-batch never retrieves another page', () => {
  const job = newTraceJob(WALLET, '1', 'binance-test', 3);
  assert.equal(step(job), true);
  assert.equal(step(job), true);
  assert.equal(step(job), true);
  assert.equal(job.pages, 3);
  // Resumed three times at the boundary: the queue still holds the next wallet,
  // and the guard still refuses it.
  for (let attempt = 0; attempt < 3; attempt += 1) assert.equal(step(job), false);
  assert.equal(job.pages, 3, 'the finished budget gained no page on resume');
});

await test('a stopped run never retrieves, whatever its budget', () => {
  const job = newTraceJob(WALLET, '1', 'binance-test', 3);
  job.stopped = true;
  assert.equal(canRetrieve(job), false);
});

await test('a budget of zero is unlimited, and a real ceiling is finite', () => {
  assert.equal(budgetOf(newTraceJob(WALLET, '1', 'x', 0)), Infinity);
  assert.equal(budgetOf(newTraceJob(WALLET, '1', 'x', 200)), 200);
});

await test('a stored run replays to exactly the pages it recorded', () => {
  const investigation = { id: 'binance-test', wallet: WALLET, depth: '1', page_budget: 200 };
  const pages = [0, 1, 2].map(index => ({ ...page(index, `cursor-${index + 1}`), index, address: WALLET, before: index === 0 ? '' : `cursor-${index}` }));
  const job = replayInvestigation(investigation, pages);
  assert.equal(job.pages, 3);
  assert.ok(canRetrieve(job), 'a run under its ceiling can still be resumed');
});

await test('the stored HYLO run is under its ceiling and resumable', () => {
  const trace = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-trace.json', 'utf8'));
  const investigation = {
    id: trace.investigation.id,
    wallet: trace.investigation.wallet,
    depth: '1',
    page_budget: trace.investigation.page_budget,
  };
  const job = newTraceJob(investigation.wallet, '1', investigation.id, investigation.page_budget);
  assert.equal(trace.investigation.pages_done, 3);
  assert.ok(trace.investigation.pages_done < budgetOf(job), 'the HYLO run never reached its budget');
});