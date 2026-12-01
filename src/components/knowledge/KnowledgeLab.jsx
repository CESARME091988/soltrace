import { useEffect, useMemo, useRef, useState } from 'react';
import {lessonInstrument} from '@/lib/lesson-instrument';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import NeuronGraph from '@/components/neuron/NeuronGraph';

export default function KnowledgeLab({ topic, tabs, intro, children }) {
  const [selected, setSelected] = useState(0);
  const [ribbon, setRibbon] = useState(null);
  useEffect(() => { setRibbon(document.getElementById('knowledge-ribbon-tabs')); }, []);
  const {nodes,edges}=useMemo(()=>lessonInstrument(topic),[topic]);
  const step=useRef(null);
  function inspect(i){setSelected(i);requestAnimationFrame(()=>step.current?.scrollIntoView({block:'nearest'}));}
  return <main className="cad-lesson"><div className="cad-graphic neuron-knowledge-host">
    {ribbon && createPortal(tabs, ribbon)}
    <NeuronGraph key={topic.name} className="neuron-knowledge" label={`${topic.name} lesson model`} caption={`${topic.name} · ${nodes.length} lesson steps`}
      nodes={nodes} edges={edges} rootId="0" selectedNode={String(selected)} onNode={(_, node) => inspect(node.data.layer)} commands/>
    </div><aside className="cad-reading">{intro}<h3>Follow the flow</h3><div>
      <p className="mb-3 text-xs text-muted-foreground">Drag to rotate. Select a numbered soma or a step in the lesson. The arrowheads show the direction of the flow.</p>
      <div className="flex flex-wrap gap-2" aria-label="Map steps">{topic.nodes.map(([name], i) => <Button type="button" key={name} size="sm" variant={selected === i ? 'default' : 'outline'} aria-pressed={selected === i} onClick={() => setSelected(i)}>{i + 1}. {name}</Button>)}</div>
      <div ref={step} className="mt-4 border-l-2 border-primary pl-4" aria-live="polite"><h3 className="font-semibold">{topic.nodes[selected][0]}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{topic.nodes[selected][1]}</p></div>
    </div>
  {children}</aside></main>;
}