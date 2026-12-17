import path from 'node:path';
import fs from 'node:fs';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'a', setup(p) {
  p.onResolve({ filter: /^@\// }, async a => { const r = await p.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  p.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  p.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/money-flow';`;
const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const mod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const rows = JSON.parse(fs.readFileSync('.tmp/hylo-live.json', 'utf8'));
const wallet = '7FLVBYpdyw8oXjzRSjAGKwfzumE5GjY6y9WM5xqMFoXE';
const r2 = v => Math.round(v * 100) / 100;
const flow = mod.buildMoneyFlow(rows, { wallet, labelFor: () => null, bridgeNameFor: () => null, includeChurn: true, bridge: null });
const subj = flow.legs.filter(l => (l.from === wallet || l.to === wallet) && l.from !== l.to);
const keep = subj.filter(l => !l.churn);
const pr = keep.filter(l => l.priced && l.usd != null);
const sent = pr.filter(l => l.from === wallet).reduce((a, l) => a + l.usd, 0);
const recv = pr.filter(l => l.to === wallet).reduce((a, l) => a + l.usd, 0);
console.log('churn-free population:', keep.length, 'priced', pr.length, 'unpriced', keep.length - pr.length);
console.log('churn-free recv', r2(recv), 'sent', r2(sent), 'net', r2(sent - recv));
console.log('production observed  recv 165132414.26  sent 147060078.29  net 18072335.97');
console.log('other observed       recv 165132414.26  sent 147093260.14  net 18039154.12');
console.log('delta recv', r2(recv - 165132414.26), 'delta sent', r2(sent - 147060078.29));
// which outbound legs, if added back, produce the higher figure
const churnOut = subj.filter(l => l.churn && l.from === wallet && l.priced);
console.log('churn outbound count', churnOut.length);
const single = churnOut.filter(l => Math.abs(l.usd - 33181.85) < 0.02);
console.log('single churn outbound ~33181.85', JSON.stringify(single.map(l => [l.signature.slice(0, 12), r2(l.usd)])));
const pairs = [];
for (let i = 0; i < churnOut.length; i += 1) for (let j = i + 1; j < churnOut.length; j += 1) {
  if (Math.abs(churnOut[i].usd + churnOut[j].usd - 33181.85) < 0.02) pairs.push([churnOut[i].signature.slice(0, 10), r2(churnOut[i].usd), churnOut[j].signature.slice(0, 10), r2(churnOut[j].usd)]);
}
console.log('churn outbound pairs ~33181.85', JSON.stringify(pairs.slice(0, 5)));
