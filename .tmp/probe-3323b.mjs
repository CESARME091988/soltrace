import path from 'node:path';
import fs from 'node:fs';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'a', setup(p) {
  p.onResolve({ filter: /^@\// }, async a => { const r = await p.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  p.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  p.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/value-moved-analytics'; export { labelIndex } from '@/lib/entity-labels'; export { bridges } from '@/lib/bridges';`;
const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const raw = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const rows = Array.isArray(raw) ? raw : (raw.rows ?? []);
const W = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const labels = m.labelIndex();
const bridgeProgram = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const predicate = m.exitFinder(a => labels.get(a) ?? null, a => bridgeProgram.get(a) ?? null);
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const totals = p => { const t = m.totalsOf(p.rows, p.churn, p.reconcile, p); return { received: money(t.receivedUsd), sent: money(t.netOutUsd), net: money(t.netDrainedUsd), movedOut: money(t.movedOutUsd), churn: p.churn.size, pairs: p.churnPairs.length }; };
const plain = m.prepareRows(rows, W);
const prod = m.prepareRows(rows, W, predicate);
console.log('no predicate :', JSON.stringify(totals(plain)));
console.log('with predicate:', JSON.stringify(totals(prod)));
for (const addr of ['3KBG9Rcr','CapuXNQo','9DrvZvy','rz5G8P']) {
  const hit = [...labels.keys()].find(k => k.startsWith(addr));
  console.log(addr, 'label=', hit ? JSON.stringify(labels.get(hit)) : 'none');
}
const key = (p, sig, hop) => { const r = p.rows.find(x => x.signature.startsWith(sig) && x.hop_index === hop); return r ? { key: m.transferKey(r), churn: p.churn.has(m.transferKey(r)), src: p.churnSource.get(m.transferKey(r)) } : null; };
for (const [sig, hop] of [['3fPyc3', 12], ['3fPyc3', 2], ['oEwtve', 0], ['32YMqY', 2], ['32YMqY', 1], ['32YMqY', 18], ['32YMqY', 19]]) {
  console.log(sig, hop, 'plain', JSON.stringify(key(plain, sig, hop)), 'prod', JSON.stringify(key(prod, sig, hop)));
}
const legsHas = (p, sig, hop) => p.rows.some(r => r.signature.startsWith(sig) && r.hop_index === hop);
console.log('oEwtve#0 present in prod population rows?', legsHas(prod, 'oEwtve', 0));
