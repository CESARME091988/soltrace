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
const a=m.buildValueAnalytics({rows,wallet,hops});
const recon=m.reconcileBridges({hops,rows,wallet});
console.log('churnCount',a.totals.churnCount,'churnUsd',a.totals.churnUsd.toFixed(2));
console.log('refund locators',recon.refundLocators.size);
const refundSig='5N6mGfZPUEHUbBqjQFXrTrkdvA4qNm4ZvfSPmhmvs8XeLbvZq7oNPBf3WSB8sckiFPuhMkY9Wuyoxzi1T5BtubWX';
const refundRows=rows.filter(r=>r.signature===refundSig);
for(const r of refundRows){
  const loc=m.transferLocator(r);
  console.log('refund leg',loc,'in churn?',a.churn?.has(m.transferKey?m.transferKey(r):loc),'classes',JSON.stringify(a.totals.churnClasses));
}
const pyusdOut=rows.filter(r=>r.mint&&r.mint.startsWith('2b1kV6')&&(r.direction==='out')).sort((x,y)=>x.block_time-y.block_time);
console.log('PYUSD out legs',pyusdOut.map(r=>`${r.signature.slice(0,8)} ${r.amount} @${new Date(r.block_time*1000).toISOString().slice(11,19)}`).join(' · '));
