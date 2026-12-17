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
const WSOL = 'So11111111111111111111111111111111111111112';
const tokenKey = r => (r.mint === WSOL || r.mint === 'SOL' ? 'SOL' : String(r.mint ?? ''));
for (const sig of ['2WqFMp', '3BCbee', '3Ed1g9', '4dmEz8', '51S34k', '32YMqY', '3zxZ6E', '4ZhwDX', 'W8ECW4', 'tsVXc2', '2USagf', '2qYDTj']) {
  const tx = p.rows.filter(r => r.signature.startsWith(sig) && tokenKey(r) === 'SOL' && (r.direction === 'in' || r.direction === 'out'));
  const ins = tx.filter(r => r.direction === 'in');
  const outs = tx.filter(r => r.direction === 'out');
  const groups = new Map();
  for (const r of outs) { const k = String(r.to_address).slice(0,6); groups.set(k, (groups.get(k) ?? 0) + (Number(r.amount) || 0)); }
  console.log(`${sig}: ins=[${ins.map(r => `${Number(r.amount).toFixed(2)}<-${String(r.from_address).slice(0,6)}`).join(', ')}] groups=[${[...groups.entries()].map(([k,v]) => `${v.toFixed(2)}->${k}`).join(', ')}]`);
}
