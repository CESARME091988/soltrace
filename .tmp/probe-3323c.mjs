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
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const totals = p => { const t = m.totalsOf(p.rows, p.churn, p.reconcile, p); return { received: money(t.receivedUsd), sent: money(t.netOutUsd), net: money(t.netDrainedUsd), movedOut: money(t.movedOutUsd), movedIn: money(t.movedInUsd), churn: p.churn.size, pairs: p.churnPairs.length, amb: p.churnAmbiguities }; };
const base = m.prepareRows(rows, W);
console.log('NEW totals:', JSON.stringify(totals(base)));
console.log('OLD totals: {"received":165047172,"sent":147148064.14,"net":-17899107.86,"movedOut":589364303.3,"churn":106,"pairs":67}');
const st = (p, sig, hop) => { const r = p.rows.find(x => x.signature.startsWith(sig) && x.hop_index === hop); return r ? `${p.churn.has(m.transferKey(r)) ? 'churn' : 'kept'}${p.churnSource.get(m.transferKey(r)) ? '/' + p.churnSource.get(m.transferKey(r)) : ''}` : 'absent'; };
for (const [sig, hop] of [['3fPyc3', 12], ['3fPyc3', 2], ['oEwtve', 0], ['32YMqY', 2], ['32YMqY', 1], ['32YMqY', 18], ['32YMqY', 19], ['3Ed1g9', 5], ['51S34k', 6], ['32YMqY', 6], ['W8ECW4', 5]]) console.log(sig, hop, st(base, sig, hop));
const rev = m.prepareRows([...rows].reverse(), W);
const same = JSON.stringify([...base.churn].sort()) === JSON.stringify([...rev.churn].sort())
  && JSON.stringify(base.churnPairs.map(p=>`${p.inKey}>${p.outKey}`).sort()) === JSON.stringify(rev.churnPairs.map(p=>`${p.inKey}>${p.outKey}`).sort())
  && JSON.stringify(totals(base)) === JSON.stringify(totals(rev));
console.log('reversed identical?', same);
// which churn legs are new/removed vs the old run is not available; report churn by source
const bySource = {};
for (const [, s] of base.churnSource) bySource[s] = (bySource[s] ?? 0) + 1;
console.log('churn by source:', JSON.stringify(bySource));
