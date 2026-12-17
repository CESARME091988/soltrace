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
const p = m.prepareRows(rows, W);
const byKey = new Map(p.rows.map(r => [m.transferKey(r), r]));
const txSets = new Map();
for (const pair of p.churnPairs) { if (pair.source !== 'transaction') continue; const set = txSets.get(pair.inKey) ?? new Set(); set.add(pair.outKey); txSets.set(pair.inKey, set); }
for (const [inKey, outs] of txSets) {
  const inflow = byKey.get(inKey);
  const peers = new Map();
  for (const k of outs) { const r = byKey.get(k); peers.set(r.to_address, (peers.get(r.to_address) ?? 0) + (Number(r.amount) || 0)); }
  if (peers.size < 2) continue;
  const total = [...peers.values()].reduce((s, v) => s + v, 0);
  const target = Number(inflow.amount) || 0;
  console.log(`${inflow.signature.slice(0,6)}#${inflow.hop_index} in ${target.toFixed(4)} from ${String(inflow.from_address).slice(0,6)} -> [${[...peers.entries()].map(([a, v]) => `${v.toFixed(4)} to ${String(a).slice(0,6)}`).join(' + ')}] sum=${total.toFixed(4)} diff=${(Math.abs(total-target)/target*100).toFixed(4)}%`);
}
console.log('multi-peer sets:', [...txSets.entries()].filter(([, outs]) => new Set([...outs].map(k => byKey.get(k).to_address)).size > 1).length, 'of', txSets.size);
