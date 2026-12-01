import {Children,cloneElement,useState,useEffect,useRef} from 'react';
import {useRouterState,useNavigate} from '@tanstack/react-router';
import {PanelRight,Box,GitFork,X} from 'lucide-react';
import ShareReport from '@/components/share/ShareReport';
import {cases} from '@/components/workspace/tree-data';
export default function CaseDocument({id,graphic,children}){
 const item=cases.find(c=>c.id===id),hash=useRouterState({select:s=>s.location.hash});const navigate=useNavigate();
 const host=useRef(null);const [film,setFilm]=useState(false);const chapter=hash&&hash!=='wallet'?hash:null;
 useEffect(()=>{if(chapter)host.current?.querySelector('[aria-label="Close evidence panel"]')?.click()},[chapter]);
 function open(key){void navigate({to:item.to,hash:key||undefined})}
 const entries=Children.toArray(children), selected=entries.find(e=>e.props.id===chapter)||entries[0];
 return <main ref={host} className={'cad-case report '+(id==='002'?'wlfi-case':'')}><div className="cad-case-switch">{id==='001'&&<div hidden><ShareReport/></div>}<button data-command="flow" aria-pressed={!film} onClick={()=>setFilm(false)}><GitFork/> Flow</button><button data-command="orbit" aria-pressed={film} onClick={()=>{setFilm(true)}}><Box/> 3D case scene</button><button data-command="evidence" aria-expanded={!!chapter} onClick={()=>open(chapter?'':'overview')}><PanelRight/> Evidence</button></div>
 <div className="cad-case-stage"><div className="cad-graphic">{cloneElement(graphic,{mode:film?'orbit':'flow', evidenceOpen:Boolean(chapter), onInspect:()=>{if(id==='001'&&chapter)open('')}})}</div>{chapter&&<aside key={chapter} className="cad-evidence" aria-label="Case evidence"><header><strong>Evidence</strong><button aria-label="Close evidence" onClick={()=>open('')}><X size={16}/></button></header>{selected}</aside>}</div></main>;
}