import { Link } from '@tanstack/react-router';
import { ArrowRight, ExternalLink } from 'lucide-react';
import KnowledgeLab from '@/components/knowledge/KnowledgeLab';
import {topics} from '@/lib/knowledge-topics';
import '@/components/knowledge/knowledge.css';
const chapters=Object.keys(topics);
export default function KnowledgeLesson({chapter}){
 const topic=topics[chapter],next=chapters[chapters.indexOf(chapter)+1];
 const tabs=<nav className="cad-topic-tabs" aria-label="Knowledge chapters">{chapters.map(key=><Link key={key} to={key==='bitcoin'?'/knowledge':'/knowledge/$chapter'} params={{chapter:key}} aria-current={key===chapter?'page':undefined}>{key==='networks'?'Cross-chain':topics[key].name}</Link>)}</nav>;
 return <KnowledgeLab topic={topic} tabs={tabs} intro={<><small>{topic.label} / {topic.name}</small><h2>{topic.title}</h2><p>{topic.intro}</p></>}><p>Learn how transactions move, how networks agree, and what changes when value crosses chains.</p>{[['Origins',topic.origin],['Math & mechanics',topic.math],['Worked example',topic.example]].map(([label,text])=><section key={label}><h3>{label}</h3><p>{text}</p></section>)}<a href={topic.source[1]} target="_blank" rel="noreferrer">{topic.source[0]} <ExternalLink size={12}/></a>{next&&<Link to="/knowledge/$chapter" params={{chapter:next}}>Next: {topics[next].name} <ArrowRight size={14}/></Link>}</KnowledgeLab>;
}