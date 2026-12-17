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
const WALLET = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const p = m.prepareRows(rows, WALLET);
const key = r => m.transferKey(r);
const partner = new Map();
for (const [k] of p.churn) {
  const row = p.rows.find(r => key(r) === k);
  if (!row || row.symbol !== 'HYLOSOL') continue;
  const other = p.rows.find(r => r.symbol === 'HYLOSOL' && key(r) !== k && p.churn.has(key(r))
    && r.direction !== row.direction && Math.abs((r.block_time ?? 0) - (row.block_time ?? 0)) <= 60
    && Math.abs(Number(r.amount) - Number(row.amount)) / Number(row.amount) <= 0.05);
  partner.set(k, other ? `${other.signature.slice(0,6)}#${other.hop_index} ${other.direction} ${Number(other.amount).toFixed(2)}` : '—');
}
const ids = ['3Ed1g9PhqSkuA9w1JnQQLJNDK6EH4ehxm2bpzLnUrADKDgZy16CCWwaxy5NXDjm5BRq46edxhAk6emtR6e2bBUvh','32YMqYcZ6ddCWnRkxr9Wk2258VQeioDL3XkX6vcyH1W7dx121wf7uUsA125f5gFDByFbYJ18QB2X6mR9MKGbtwRC','51S34kQyDsbYHUWDb3TTdxoNoymUVQRPPtHr8hSTFFR8bMqiybCJ7XXHbfrCRheqpUZcUNEEpHUzt5AMonzdzZZz','W8ECW4qmveCfXjksMMYWkXSBaTytFbSKrs3XnzebXxa4wibptKwq4L4KQtfQaaNuco6p9c7LFTnVt1mARvACBHS'];
const four = p.rows.filter(r => ids.includes(r.signature) && r.direction === 'out' && r.symbol === 'HYLOSOL' && [5,6].includes(r.hop_index)).map(r => {
  const target = Number(r.amount);
  const cands = p.rows.filter(o => o.direction === 'in' && o.symbol === 'HYLOSOL'
    && Math.abs((o.block_time ?? 0) - (r.block_time ?? 0)) <= 60
    && Math.abs(Number(o.amount) - target) / target <= 0.05)
    .map(o => ({ id: `${o.signature.slice(0,6)}#${o.hop_index}`, amt: Number(Number(o.amount).toFixed(2)), diff: Number((Math.abs(Number(o.amount) - target) / target * 100).toFixed(3)), gap: (o.block_time ?? 0) - (r.block_time ?? 0), churn: p.churn.has(key(o)) }));
  return { id: `${r.signature.slice(0,6)}#${r.hop_index}`, amt: target, usd: Math.round((r.value_usd ?? 0) * 100) / 100, churn: p.churn.has(key(r)), cands: cands.sort((a, b) => a.diff - b.diff).slice(0, 4) };
});
console.log('HYLOSOL churn pairs (this minute):', JSON.stringify([...partner.entries()].map(([k, v]) => { const row = p.rows.find(r => key(r) === k); return `${row.signature.slice(0,6)}#${row.hop_index} ${row.direction} ${Number(row.amount).toFixed(2)} -> ${v}`; })));
console.log('four:', JSON.stringify(four, null, 1));
