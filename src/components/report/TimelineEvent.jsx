import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
export default function TimelineEvent({event:[time,chain,label,detail,number]}){
 const [open,setOpen]=useState(false),stamp=time==='Time unspecified'?time:`${time} UTC`;
 return <li><button type="button" className="timeline-card" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span className="timeline-stamp">{stamp}</span><strong>{chain}</strong><span className="font-mono">{number??'Amount not reported'}</span><span className="timeline-label">{label}<ChevronDown size={14}/></span></button>{open&&<div className="cad-event-detail"><small>29 Oct 2026 · {stamp}</small><h3>{chain}: {label}</h3>{number&&<span className="font-mono">{number}</span>}<p>{detail}</p></div>}</li>;
}