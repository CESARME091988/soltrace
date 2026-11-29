import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {canTraceDepth,validWallet,numeric} from '@/lib/trace-model';
import {requireUser} from '@/lib/auth-middleware';
import {activeTracePass} from '@/lib/trace-pass.server';
import {tiers} from '@/lib/solana-tiers';
import {includesCircleProgram} from '@/lib/trace-cctp.server';
import {memecoinTrades} from '@/lib/trace-memecoin.server';

export const getTracePass = createServerFn().middleware([requireUser]).handler(({context}) => activeTracePass(context));
export const historyPage=createServerFn({method:'POST'}).middleware([requireUser]).validator(z.object({address:z.string().max(44).refine(validWallet),depth:z.literal([1,3,5,'unlimited']),before:z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/).optional()})).handler(async({data,context})=>{
 const pass=await activeTracePass(context);
 if(!pass || !canTraceDepth(data.depth,tiers[pass.tier].maxDepth))return {accessDenied:true,error:pass?'This trace depth requires a higher tier.':'An active tracing pass is required.'};
 const {secrets}=await import('base44:runtime');const key=secrets.get('HELIUS_API_KEY');if(!key)return {error:'Live tracing needs a Helius API key. Add it in the secure setup form, then retry.'};
 const u=new URL('https://api-mainnet.helius-rpc.com/v0/addresses/'+data.address+'/transactions');u.searchParams.set('api-key',key);u.searchParams.set('limit','100');u.searchParams.set('token-accounts','balanceChanged');u.searchParams.set('commitment','finalized');if(data.before)u.searchParams.set('before-signature',data.before);
 let r;try{r=await fetch(u,{signal:AbortSignal.timeout(25000)})}catch{return {error:'Helius did not respond. Resume to retry this page.'}}
 if(!r.ok)return {error:r.status===429?'Helius rate limit reached. Your progress is saved for this search.':r.status===401||r.status===403?'Helius denied access. Check the mainnet key and plan permissions.':'Helius could not return this page. Resume to retry.',wait:r.status===429?Math.min(3600,Math.max(5,Number(r.headers.get('retry-after'))||10)):0};
 const raw=await r.json();if(!Array.isArray(raw))return {error:'Unexpected history response from Helius.'};
 const rows=raw.map(t=>{const transfers=[];if(!t.transactionError){for(const v of t.nativeTransfers||[])if(v.fromUserAccount&&v.toUserAccount&&Number.isSafeInteger(v.amount))transfers.push({a:v.fromUserAccount,b:v.toUserAccount,token:'SOL',units:String(v.amount),decimals:9});for(const v of t.tokenTransfers||[])if(v.fromUserAccount&&v.toUserAccount&&v.mint&&Number.isFinite(v.tokenAmount)&&v.tokenAmount>=0)transfers.push({a:v.fromUserAccount,b:v.toUserAccount,token:v.mint,...numeric(v.tokenAmount)})}return {sig:t.signature,time:t.timestamp,source:t.source,type:t.type,failed:!!t.transactionError,bridgeCandidate:pass.tier==='full'&&!t.transactionError&&includesCircleProgram(t.instructions),...(pass.tier==='full' ? {memecoinTrades:memecoinTrades(t)} : {}),programs:[...new Set((t.instructions||[]).map(i=>i.programId).filter(Boolean))],transfers}});
 return {rows,next:raw.length?raw.at(-1).signature:null};
});