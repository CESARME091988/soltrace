import {useRef,useState,useEffect} from 'react';
import {historyPage} from '@/lib/trace-history';
import {validWallet} from '@/lib/trace-model';
export default function useTrace(onAccessDenied,onPreviewChange,testTier){const active=useRef(null),seq=useRef(0);const [view,show]=useState(null),[busy,loading]=useState(false),[wait,delay]=useState(false);const timer=useRef(null);
 useEffect(()=>()=>{seq.current++;clearTimeout(timer.current)},[]);
 function emit(j,msg=''){show({root:j.root,rows:[...j.tx.values()],accounts:new Map(j.accounts),hops:new Map(j.hops),pages:j.pages,remaining:j.q.length,depth:j.depth,msg,preview:j.preview})}
 async function run(j){const id=++seq.current;loading(true);delay(false);let count=0;try{while(j.q.length&&id===seq.current){const v=j.q[0],page=await historyPage({data:{address:v.a,before:v.before,depth:j.depth,testTier}});if(id!==seq.current)return;
 if(page.preview){j.preview=page.preview;onPreviewChange?.(page.preview)}
 if(page.accessDenied)onAccessDenied?.();
 if(page.error){if(page.wait){delay(true);timer.current=setTimeout(()=>delay(false),page.wait*1000)}emit(j,page.error);return}
 if(page.next&&v.before===page.next){emit(j,'Helius repeated its cursor. Paused to avoid duplicate requests.');return}
 for(const t of page.rows){if(!j.tx.has(t.sig))j.tx.set(t.sig,t);if(!j.accounts.has(v.a))j.accounts.set(v.a,new Set());j.accounts.get(v.a).add(t.sig);if(j.depth==='unlimited'||v.hop+1<j.depth)for(const f of t.transfers){const a=f.a===v.a?f.b:f.b===v.a?f.a:null;if(a&&validWallet(a)&&!j.seen.has(a)){j.seen.add(a);j.hops.set(a,v.hop+1);j.q.push({a,hop:v.hop+1})}}}
 j.pages++;if(page.next)v.before=page.next;else j.q.shift();emit(j);if(++count===25&&j.q.length){emit(j,'Paused after 25 page requests to protect your Helius credits.');return}if(j.q.length)await new Promise(r=>setTimeout(r,200));}
 }catch{if(id===seq.current)emit(j,'History could not be loaded. Resume from the last successful page.')}finally{if(id===seq.current)loading(false)}}
 function start(root,depth){clearTimeout(timer.current);const j={root,depth,q:[{a:root,hop:0}],seen:new Set([root]),hops:new Map([[root,0]]),accounts:new Map(),tx:new Map(),pages:0};active.current=j;emit(j);run(j)}
 function pause(){seq.current++;loading(false);emit(active.current,'Trace paused. Resume without reloading earlier pages.')}
 return {view,busy,wait,start,pause,resume:()=>run(active.current)};
}