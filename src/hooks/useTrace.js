import {useRef,useState,useEffect} from 'react';
import {historyPage} from '@/lib/trace-history';
import {applyTracePage,newTraceJob} from '@/lib/investigation-progress';
const snapshot = (job, msg = '') => ({ root: job.root, rows: [...job.tx.values()], accounts: new Map(job.accounts), hops: new Map(job.hops), pages: job.pages, remaining: job.q.length, depth: job.depth, msg, preview: job.preview });
export default function useTrace(onAccessDenied,onPreviewChange,initialJob){const active=useRef(initialJob ?? null),seq=useRef(0);const [view,show]=useState(()=>initialJob ? snapshot(initialJob) : null),[busy,loading]=useState(false),[wait,delay]=useState(false);const timer=useRef(null);
 useEffect(()=>()=>{seq.current++;clearTimeout(timer.current)},[]);
 function emit(j,msg=''){show(snapshot(j,msg))}
 async function run(j){const id=++seq.current;loading(true);delay(false);let count=0;try{while(j.q.length&&id===seq.current){const v=j.q[0],page=await historyPage({data:{address:v.a,before:v.before,depth:j.depth,investigationId:j.investigationId,pageIndex:j.investigationId ? j.pages : undefined}});if(id!==seq.current)return;
 if(page.preview){j.preview=page.preview;onPreviewChange?.(page.preview)}
 if(page.accessDenied)onAccessDenied?.();
 if(page.error){if(page.wait){delay(true);timer.current=setTimeout(()=>delay(false),page.wait*1000)}emit(j,page.error);return}
 if(!applyTracePage(j,page)){emit(j,'Helius repeated its cursor. Paused to avoid duplicate requests.');return}
 emit(j);if(++count===25&&j.q.length){emit(j,'Paused after 25 page requests to protect your Helius credits.');return}if(j.q.length)await new Promise(r=>setTimeout(r,200));}
 }catch{if(id===seq.current)emit(j,'History could not be loaded. Resume from the last successful page.')}finally{if(id===seq.current)loading(false)}}
 function start(root,depth){clearTimeout(timer.current);const j=newTraceJob(root,depth);active.current=j;emit(j);run(j)}
 function pause(){seq.current++;loading(false);emit(active.current,'Trace paused. Resume without reloading earlier pages.')}
 return {view,busy,wait,start,pause,resume:()=>run(active.current)};
}