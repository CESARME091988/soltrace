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
const now = m.prepareRows(rows, W);
const money = v => Math.round((Number(v) || 0) * 100) / 100;
const totals = p => { const t = m.totalsOf(p.rows, p.churn, p.reconcile, p); return { received: money(t.receivedUsd), sent: money(t.netOutUsd), net: money(t.netDrainedUsd) }; };

// The committed matcher as it was before this checkpoint, reproduced exactly.
const WSOL = 'So11111111111111111111111111111111111111112';
const tokenKey = r => (r.mint === WSOL || r.mint === 'SOL' ? 'SOL' : String(r.mint ?? ''));
const sameSize = (v, t) => t > 0 && Math.abs(v - t) / t <= 0.05;
const at = r => r.block_time ?? 0;
const churn = new Set();
const legs = now.rows.filter(r => r.direction === 'in' || r.direction === 'out');
const byTx = new Map();
for (const row of legs) { const k = `${row.signature}|${tokenKey(row)}`; (byTx.get(k) ?? byTx.set(k, []).get(k)).push(row); }
for (const list of byTx.values()) {
  const ins = list.filter(r => r.direction === 'in'); const outs = list.filter(r => r.direction === 'out');
  if (!ins.length || !outs.length) continue;
  const byPeer = new Map();
  for (const r of outs) (byPeer.get(r.to_address) ?? byPeer.set(r.to_address, []).get(r.to_address)).push(r);
  for (const group of byPeer.values()) {
    const total = group.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    for (const inflow of ins) if (sameSize(total, Number(inflow.amount) || 0)) { churn.add(m.transferKey(inflow)); for (const r of group) churn.add(m.transferKey(r)); }
  }
}
const byToken = new Map();
for (const row of legs) { if (churn.has(m.transferKey(row))) continue; const k = tokenKey(row); (byToken.get(k) ?? byToken.set(k, []).get(k)).push(row); }
const idOf = r => m.transferKey(r);
for (const token of [...byToken.keys()].sort()) {
  const list = byToken.get(token);
  const ins = list.filter(r => r.direction === 'in').sort((a, b) => at(a) - at(b) || (idOf(a) < idOf(b) ? -1 : 1));
  const outs = list.filter(r => r.direction === 'out').sort((a, b) => at(a) - at(b) || (idOf(a) < idOf(b) ? -1 : 1));
  for (const inflow of ins) {
    if (churn.has(idOf(inflow))) continue;
    const target = Number(inflow.amount) || 0;
    let best = null;
    for (const outflow of outs) {
      if (churn.has(idOf(outflow))) continue;
      const gap = at(outflow) - at(inflow);
      if (gap > 60) break; if (gap < -60) continue;
      const q = Number(outflow.amount) || 0;
      if (!sameSize(q, target)) continue;
      const c = { key: idOf(outflow), difference: Math.abs(q - target), distance: Math.abs(gap) };
      if (!best || c.difference < best.difference || (c.difference === best.difference && c.distance < best.distance)) best = c;
    }
    if (best) { churn.add(idOf(inflow)); churn.add(best.key); }
  }
}
const old = { rows: now.rows, churn, reconcile: now.reconcile };
const label = k => { const r = now.rows.find(x => m.transferKey(x) === k); return r ? `${r.signature.slice(0,6)}#${r.hop_index} ${r.direction} ${Number(r.amount).toFixed(2)} ${r.symbol} $${money(r.value_usd)} t=${r.block_time}` : k; };
console.log('OLD:', JSON.stringify(totals(old)), 'churn', churn.size);
console.log('NEW:', JSON.stringify(totals(now)), 'churn', now.churn.size);
const released = [...churn].filter(k => !now.churn.has(k)).map(label);
const added = [...now.churn].filter(k => !churn.has(k)).map(label);
console.log(`RELEASED (${released.length}):`); for (const r of released) console.log('  ', r);
console.log(`ADDED (${added.length}):`); for (const r of added) console.log('  ', r);
