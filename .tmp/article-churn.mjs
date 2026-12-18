import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'alias', setup(b) {
  b.onResolve({ filter: /^@\// }, async a => { const r = await b.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  b.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/value-moved-analytics'; export { labelIndex } from '@/lib/entity-labels'; export { bridges } from '@/lib/bridges'; export { reconcileBridges } from '@/lib/bridge-reconciliation';`;
const built = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const rows = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const WALLET = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const labels = m.labelIndex();
const bridgeProgram = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const prepared = m.prepareRows(rows, WALLET, m.exitFinder(a => labels.get(a) ?? null, a => bridgeProgram.get(a) ?? null));
const churnRows = prepared.rows.filter(r => prepared.churn.has(m.transferKey(r)));
const sigs = new Set(churnRows.map(r => r.signature));
const times = churnRows.map(r => r.block_time).filter(Boolean).sort((a, b) => a - b);
console.log(JSON.stringify({
  churnLegs: churnRows.length,
  churnTransactions: sigs.size,
  spanSeconds: times.length ? times[times.length - 1] - times[0] : null,
  from: times[0] ? new Date(times[0] * 1000).toISOString() : null,
  to: times.length ? new Date(times[times.length - 1] * 1000).toISOString() : null,
  pairs: prepared.churnPairs.length,
  ambiguity: prepared.churnAmbiguities,
  classes: m.churnClasses(prepared.rows, prepared.churn),
  verifiedUsd: m.totalsOf(prepared.rows, prepared.churn).verifiedFlashLoanUsd,
}, null, 1));
