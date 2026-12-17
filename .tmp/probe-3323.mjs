import path from 'node:path';
import fs from 'node:fs';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'a', setup(p) {
  p.onResolve({ filter: /^@\// }, async a => { const r = await p.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  p.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  p.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const out = await build({ stdin: { contents: `export * from '@/lib/value-moved-analytics';`, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const raw = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const rows = Array.isArray(raw) ? raw : (raw.rows ?? []);
const W = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const p = m.prepareRows(rows, W);
const bySig = sig => p.rows.filter(r => r.signature.startsWith(sig));
const show = r => `${r.signature.slice(0,6)}#${r.hop_index} ${r.direction} ${Number(r.amount).toFixed(6)} ${r.symbol} $${Number(r.value_usd ?? 0).toFixed(2)} t=${r.block_time} from=${String(r.from_address).slice(0,6)} to=${String(r.to_address).slice(0,6)} mint=${String(r.mint).slice(0,6)}`;
console.log('--- 32YMqY transaction ---');
for (const r of bySig('32YMqYcZ6ddCWnRkxr9Wk2258VQeioDL3XkX6vcyH1W7dx121wf7uUsA125f5gFDByFbYJ18QB2X6mR9MKGbtwRC').sort((a,b)=>(a.hop_index??0)-(b.hop_index??0))) console.log(show(r));
console.log('--- 3fPyc3 (inflow 12) ---');
for (const r of bySig('3fPyc3RtCmueCt8RgS51FApvRUf7aHf4y7aksKT1Wwq2feaknuy7GwR5r2uq4LNDvc4FDxTTti5Qnj4MoDBCNzfo')) console.log(show(r));
console.log('--- oEwtve (outflow 0) ---');
for (const r of bySig('oEwtve')) console.log(show(r));
const pairIn = p.rows.find(r => r.signature.startsWith('3fPyc3') && r.hop_index === 12);
const pairOut = p.rows.find(r => r.signature.startsWith('oEwtve') && r.hop_index === 0);
console.log('--- pair ---');
console.log('in ', show(pairIn));
console.log('out', show(pairOut));
console.log('same counterparty?', pairIn.from_address === pairOut.to_address, 'gap(s)=', (pairIn.block_time ?? 0) - (pairOut.block_time ?? 0));
console.log('pair classified churn?', p.churn.has(m.transferKey(pairIn)), p.churn.has(m.transferKey(pairOut)), p.churnSource.get(m.transferKey(pairIn)));
console.log('--- who else touches these peers in the population ---');
for (const addr of [pairIn.from_address, pairOut.to_address]) {
  const touching = p.rows.filter(r => r.from_address === addr || r.to_address === addr);
  const peers = new Map();
  for (const r of touching) { const other = r.from_address === addr ? r.to_address : r.from_address; peers.set(other, (peers.get(other) ?? 0) + 1); }
  console.log(String(addr).slice(0,8), 'rows=', touching.length, 'peers=', [...peers.keys()].map(a => String(a).slice(0,6)).join(','));
}
console.log('--- SOL vs WSOL token keys ---');
const solMints = new Map();
for (const r of p.rows) if (/SOL/.test(String(r.symbol))) solMints.set(`${r.symbol}|${String(r.mint)}`, (solMints.get(`${r.symbol}|${String(r.mint)}`) ?? 0) + 1);
console.log([...solMints.entries()].map(([k,v]) => `${k} x${v}`).join(' | '));
