import {short,tokenName} from '@/lib/trace-model';
import {transferFact} from '@/lib/transfer-fact';
// Instrument relationships are transaction-level context, never transfers to a program or mint.
// showInfra turns the program and token-mint nodes on and off; with it off they are
// never built, so the graph reads as counterparties only.
export function traceInstrument(base,root,rows,valueLabels=null,showInfra=true){
 const owners=new Map(),direct=new Set(), extra=new Map(), relates=new Map();
 for(const n of base.nodes)for(const a of n.data.members??[n.data.address??n.id])owners.set(a,n.id);
 for(const e of base.edges){if(e.source===root)direct.add(e.target);if(e.target===root)direct.add(e.source);}
 if(showInfra)for(const t of rows){if(t.failed)continue;for(const f of t.transfers){
  const participants=new Set([owners.get(f.a),owners.get(f.b)].filter(a=>a&&(a===root||direct.has(a))));
  for(const [type,address] of [...(t.programs||[]).map(a=>['program',a]),...(f.token==='SOL'?[]:[['mint',f.token]])]){
   const id=`${type}:${address}`;
   if(!participants.size||(!extra.has(id)&&extra.size>=24))continue;
   if(!extra.has(id))extra.set(id,{id,data:{address,type,label:`${type} · ${tokenName(address)}`,records:[]}});
   const entry={...f,t};extra.get(id).data.records.push(entry);
   for(const a of participants){const key=`${a}>${id}`;if(!relates.has(key))relates.set(key,{id:key,source:a,target:id,relation:true,data:{transfers:[]}});relates.get(key).data.transfers.push(entry);}
  }
 }}
 const nodes=[...base.nodes.map(n=>({...n,data:{...n.data,type:'wallet',calloutLabel:n.data.calloutLabel??`wallet · ${n.data.members?.length>1?`${n.data.members.length} addresses`:short(n.data.address??n.id)}`}})),...extra.values()];
 const rings=[[],[],[],[]];for(const n of nodes)rings[n.id===root?0:direct.has(n.id)?1:n.data.type!=='wallet'?2:3].push(n);
 rings.forEach((group,k)=>group.forEach((n,i)=>{const angle=(i+.11*k)*2*Math.PI/group.length-.72*k,r=[0,1,1.95,2.7][k];n.data.ring=k;n.data.xyz=[r*Math.cos(angle),r*Math.sin(angle),.11*Math.sin(angle*2)*k];}));
 const edges=[...base.edges,...relates.values()].map(e=>{const fact=transferFact(e.data.transfers);const extra=valueLabels?.[e.id];return {...e,label:extra?(fact?`${fact} / ${extra}`:extra):fact,ariaLabel:e.relation?`Transaction context, not a payment: ${fact}`:e.ariaLabel};});
 return {nodes,edges};
}