import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ClientOnly } from '@tanstack/react-router';
import { Box, GitFork, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import KnowledgeFlowMap from '@/components/knowledge/KnowledgeFlowMap';

const KnowledgeOrbit = lazy(() => import('@/components/knowledge/KnowledgeOrbit'));

export default function KnowledgeLab({ topic }) {
  const [view, setView] = useState('orbit');
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => { setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  const fallback = useCallback(() => { setUnavailable(true); setView('flow'); }, []);
  const loading = <div className="knowledge-viewport grid place-items-center text-sm text-muted-foreground" role="status">Preparing the 3D map…</div>;
  return <section aria-labelledby="knowledge-lab-title" className="min-w-0 overflow-hidden rounded-xl border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
      <div><p className="font-mono text-xs uppercase tracking-widest text-primary">Interactive model</p><h2 id="knowledge-lab-title" className="mt-1 text-xl font-semibold">Follow the flow</h2></div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" aria-pressed={view === 'orbit'} disabled={unavailable} onClick={() => setView('orbit')}><Box size={15}/> 3D map</Button>
        <Button type="button" size="sm" variant="outline" aria-pressed={view === 'flow'} onClick={() => setView('flow')}><GitFork size={15}/> Flow map</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={15}/> : <Play size={15}/>} {playing ? 'Pause' : 'Animate'}</Button>
      </div>
    </div>
    <ClientOnly fallback={loading}>{view === 'orbit' ? <Suspense fallback={loading}><KnowledgeOrbit topic={topic} selected={selected} onSelect={setSelected} playing={playing} onUnavailable={fallback}/></Suspense> : <KnowledgeFlowMap topic={topic} selected={selected} onSelect={setSelected} playing={playing}/>}</ClientOnly>
    <div className="border-t p-4 sm:p-6">
      <p className="mb-3 text-xs text-muted-foreground">{unavailable ? '3D is unavailable on this device. You can still explore the flow map.' : view === 'orbit' ? 'Drag to rotate. Select a numbered node or a step below.' : 'Pan or zoom the map and select a node or a step below.'} The arrows show direction in this illustrative model.</p>
      <div className="flex flex-wrap gap-2" aria-label="Map steps">{topic.nodes.map(([name], i) => <Button type="button" key={name} size="sm" variant={selected === i ? 'default' : 'outline'} aria-pressed={selected === i} onClick={() => setSelected(i)}>{i + 1}. {name}</Button>)}</div>
      <div className="mt-4 border-l-2 border-primary pl-4" aria-live="polite"><h3 className="font-semibold">{topic.nodes[selected][0]}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{topic.nodes[selected][1]}</p></div>
    </div>
  </section>;
}