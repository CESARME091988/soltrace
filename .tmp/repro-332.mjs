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
const build1 = inc => mod.buildMoneyFlow(rows, { wallet, labelFor: () => null, bridgeNameFor: () => null, includeChurn: inc, bridge: null });
const stats = flow => {
  const subj = flow.legs.filter(l => (l.from === wallet || l.to === wallet) && l.from !== l.to);
  const priced = subj.filter(l => l.priced && l.usd != null);
  const sent = priced.filter(l => l.from === wallet).reduce((a, l) => a + l.usd, 0);
  const recv = priced.filter(l => l.to === wallet).reduce((a, l) => a + l.usd, 0);
  return { total: flow.legs.length, subj: subj.length, priced: priced.length, unpriced: subj.length - priced.length,
    recv: r2(recv), sent: r2(sent), net: r2(sent - recv), churn: subj.filter(l => l.churn).length };
};
const all = build1(true), free = build1(false);
console.log('includeChurn=true ', JSON.stringify(stats(all)));
console.log('includeChurn=false', JSON.stringify(stats(free)));
const churnOut = all.legs.filter(l => l.churn && l.from === wallet && l.priced);
console.log('churn outbound legs', churnOut.length, 'sum', r2(churnOut.reduce((a, l) => a + l.usd, 0)));
console.log('churn legs valued ~33181.85:', JSON.stringify(churnOut.filter(l => Math.abs(l.usd - 33181.85) < 0.02).map(l => [l.signature.slice(0, 12), r2(l.usd)])));
console.log('all outbound legs valued ~33181.85:', JSON.stringify(all.legs.filter(l => l.from === wallet && l.priced && Math.abs(l.usd - 33181.85) < 0.02).map(l => [l.signature.slice(0, 12), r2(l.usd), !!l.churn])));
console.log('free sent + 33181.85 =', r2(stats(free).sent + 33181.85));
console.log('free sent =', r2(stats(free).sent), ' target 147060078.29 ; all sent =', r2(stats(all).sent), ' target 147093260.14');
