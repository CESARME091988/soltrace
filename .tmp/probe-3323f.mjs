import path from 'node:path';
import fs from 'node:fs';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'a', setup(p) {
  p.onResolve({ filter: /^@\// }, async a => { const r = await p.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  p.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  p.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/value-moved-analytics';`;
const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const raw = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const rows = Array.isArray(raw) ? raw : (raw.rows ?? []);
const W = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const p = m.prepareRows(rows, W);
const t = m.totalsOf(p.rows, p.churn, p.reconcile, p);
console.log('NEW:', JSON.stringify({ received: money(t.receivedUsd), sent: money(t.netOutUsd), net: money(t.netDrainedUsd), movedOut: money(t.movedOutUsd), churn: p.churn.size, pairs: p.churnPairs.length, amb: p.churnAmbiguities }));
// allocation integrity
const inUse = new Map(); const outUse = new Map();
for (const pair of p.churnPairs) { inUse.set(pair.inKey, (inUse.get(pair.inKey) ?? 0) + 1); outUse.set(pair.outKey, (outUse.get(pair.outKey) ?? 0) + 1); }
const burstInDup = [...inUse.entries()].filter(([k, n]) => n > 1 && p.churnSource.get(k) === 'burst');
const outDup = [...outUse.entries()].filter(([, n]) => n > 1);
console.log('burst inflow reused:', burstInDup.length, 'outflow reused:', outDup.length);
const st = (sig, hop) => { const r = p.rows.find(x => x.signature.startsWith(sig) && x.hop_index === hop); return r ? `${p.churn.has(m.transferKey(r)) ? 'churn' : 'kept'}/${p.churnSource.get(m.transferKey(r)) ?? '-'}` : 'absent'; };
console.log('four:', ['3Ed1g9:5', '51S34k:6', '32YMqY:6', 'W8ECW4:5'].map(s => `${s}=${st(s.split(':')[0], Number(s.split(':')[1]))}`).join(' '));
console.log('swap pair: 3fPyc3#12=', st('3fPyc3', 12), '3fPyc3#2=', st('3fPyc3', 2), 'oEwtve#0=', st('oEwtve', 0));
console.log('32YMqY: #1=', st('32YMqY', 1), '#18=', st('32YMqY', 18), '#19=', st('32YMqY', 19));
const rev = m.prepareRows([...rows].reverse(), W);
const tr = m.totalsOf(rev.rows, rev.churn, rev.reconcile, rev);
console.log('reversed identical:', JSON.stringify([...p.churn].sort()) === JSON.stringify([...rev.churn].sort())
  && JSON.stringify(p.churnPairs.map(x => `${x.inKey}>${x.outKey}`).sort()) === JSON.stringify(rev.churnPairs.map(x => `${x.inKey}>${x.outKey}`).sort())
  && money(tr.netOutUsd) === money(t.netOutUsd) && money(tr.receivedUsd) === money(t.receivedUsd));
