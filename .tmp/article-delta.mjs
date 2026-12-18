import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'alias', setup(b) {
  b.onResolve({ filter: /^@\// }, async a => { const r = await b.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  b.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/value-moved-analytics'; export { labelIndex } from '@/lib/entity-labels'; export { bridges } from '@/lib/bridges'; export { reconcileBridges } from '@/lib/bridge-reconciliation'; export { bridgeHops } from '@/lib/bridge-hops'; export { poisoning } from '@/lib/trace-insights';`;
const built = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const trace = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-trace.json', 'utf8'));
const rows = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const WALLET = trace.investigation.wallet;
const labels = m.labelIndex();
const bridgeProgram = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const labelFor = a => labels.get(a) ?? null;
const bridgeNameFor = a => bridgeProgram.get(a) ?? null;
const hidden = m.poisoning({ root: WALLET, rows: trace.rows }).hidden;
const hops = m.bridgeHops({ root: WALLET, rows: trace.rows }, { hidden });
const bridge = m.reconcileBridges({ hops, rows, wallet: WALLET });
const plain = m.prepareRows(rows, WALLET, m.exitFinder(labelFor, bridgeNameFor));
const withLoc = m.prepareRows(rows, WALLET, m.exitFinder(labelFor, bridgeNameFor, bridge.byLocator));
const keys = p => new Set(p.churn);
const onlyPlain = [...keys(plain)].filter(k => !keys(withLoc).has(k));
console.log(JSON.stringify({
  plainLegs: plain.churn.size, plainPairs: plain.churnPairs.length,
  locatorLegs: withLoc.churn.size, locatorPairs: withLoc.churnPairs.length,
  dropped: onlyPlain.length,
  droppedRows: onlyPlain.map(k => { const r = plain.rows.find(x => m.transferKey(x) === k); return r ? { sig: r.signature, hop: r.hop_index, from: r.from_address, to: r.to_address, usd: r.value_usd, sym: r.symbol } : null; }),
}, null, 1));
