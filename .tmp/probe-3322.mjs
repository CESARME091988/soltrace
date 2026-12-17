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
const rows = Array.isArray(raw) ? raw : (raw.rows ?? raw.items ?? []);
const WALLET = raw.wallet ?? '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const SIGS = ['3Ed1g9PhqSkuA9w1JnQQLJNDK6EH4ehxm2bpzLnUrADKDgZy16CCWwaxy5NXDjm5BRq46edxhAk6emtR6e2bBUvh','32YMqYcZ6ddCWnRkxr9Wk2258VQeioDL3XkX6vcyH1W7dx121wf7uUsA125f5gFDByFbYJ18QB2X6mR9MKGbtwRC','51S34kQyDsbYHUWDb3TTdxoNoymUVQRPPtHr8hSTFFR8bMqiybCJ7XXHbfrCRheqpUZcUNEEpHUzt5AMonzdzZZz','W8ECW4qmveCfXjksMMYWkXSBaTytFbSKrs3XnzebXxa4wibptKwq4L4KQtfQaaNuco6p9c7LFTnVt1mARvACBHS'];
const run = list => {
  const p = m.prepareRows(list, WALLET);
  const t = m.totalsOf(p.rows, p.churn, p.reconcile, p);
  const four = SIGS.map(sig => {
    const hits = p.rows.filter(r => r.signature === sig && r.from_address === WALLET && r.symbol === 'HYLOSOL');
    return hits.map(r => `${sig.slice(0,6)}#${r.hop_index} ${r.amount} ${r.churn ? 'CHURN:' + p.churnSource.get(m.transferKey(r)) : 'kept'}`);
  });
  return { legs: p.rows.length, churn: p.churn.size, ambiguous: p.churnAmbiguities, recv: Math.round(t.receivedUsd*100)/100, sent: Math.round(t.netOutUsd*100)/100, net: Math.round(t.netDrainedUsd*100)/100, movedOut: Math.round(t.movedOutUsd*100)/100, four };
};
const a = run(rows);
const b = run([...rows].reverse());
console.log('rows', rows.length, 'wallet', String(WALLET).slice(0,6));
console.log('original', JSON.stringify({ ...a, four: undefined }));
console.log('reversed', JSON.stringify({ ...b, four: undefined }));
console.log('identical', JSON.stringify({ ...a, four: undefined }) === JSON.stringify({ ...b, four: undefined }));
console.log('four', JSON.stringify(a.four));
