import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'a', setup(p){ p.onResolve({filter:/^@\//}, async a => { const r = await p.resolve(path.join('src', a.path.slice(2)), {kind:a.kind, resolveDir:root, importer:a.importer}); return r.errors.length?{errors:r.errors}:{path:r.path}; }); p.onResolve({filter:/\.css$/},()=>({path:'s',namespace:'s'})); p.onLoad({filter:/.*/,namespace:'s'},()=>({contents:'',loader:'js'})); } };
const b = await build({ stdin:{contents:"export * from '@/lib/bridge-hops';\nexport * from '@/lib/bridge-reconciliation';\nexport * from '@/lib/value-moved-analytics';\nexport * from '@/lib/transfer-identity';",resolveDir:root,loader:'js'}, bundle:true, write:false, format:'esm', platform:'node', jsx:'automatic', loader:{'.js':'jsx','.jsx':'jsx'}, plugins:[alias], logLevel:'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(b.outputFiles[0].text).toString('base64')}`);
const f = n => JSON.parse(fs.readFileSync(path.join('src','tests','fixtures',n),'utf8'));
const trace=f('hylo-trace.json'), priced=f('hylo-priced.json');
const wallet=trace.investigation.wallet;
const view={root:wallet,rows:trace.rows,pages:trace.pages,remaining:0};
const rows=priced.map(r=>({...r,direction:r.direction??m.directionOf(r,wallet)}));
const hops=m.bridgeHops(view);
const recon=m.reconcileBridges({hops,rows,wallet});
const prep=m.prepareRows(rows,wallet,m.exitFinder(()=>null,()=>null,recon.byLocator,recon.refundLocators));
const sig='5N6mGfZPUEHUbBqjQFXrTrkdvA4qNm4ZvfSPmhmvs8XeLbvZq7oNPBf3WSB8sckiFPuhMkY9Wuyoxzi1T5BtubWX';
for(const r of rows.filter(x=>x.signature===sig)){
  const key=m.transferKey({...r,direction:m.directionOf(r,wallet)});
  console.log('refund leg',m.transferLocator(r),'in churn?',prep.churn.has(key),'source',prep.churnSource.get(key)??'-');
}
// what pairs with it: same token, same size, within 60s
const ref=rows.find(x=>x.signature===sig);
const cand=rows.filter(x=>x!==ref&&x.mint===ref.mint&&(x.direction??m.directionOf(x,wallet))==='out').map(x=>({x,gap:(x.block_time-ref.block_time),size:Math.abs(x.amount-ref.amount)/ref.amount}));
console.log('same-token out legs near the refund',JSON.stringify(cand.map(c=>({sig:c.x.signature.slice(0,8),amount:c.x.amount,gap:c.gap,size:c.size.toExponential(2)}))));
