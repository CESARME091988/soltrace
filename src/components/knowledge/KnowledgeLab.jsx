import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import NeuronGraph from '@/components/neuron/NeuronGraph';

export default function KnowledgeLab({ topic, tabs, intro, children }) {
  const [selected, setSelected] = useState(0);
  const [ribbon, setRibbon] = useState(null);
  useEffect(() => { setRibbon(document.getElementById('knowledge-ribbon-tabs')); }, []);
  const {nodes, edges, rootId} = useMemo(() => {
    const degree = topic.nodes.map((_, i) => topic.edges.filter(edge => edge.includes(i)).length);
    const center = Math.floor(degree.length / 2);
    const root = degree.reduce((best, count, i) => count > degree[best] || (count === degree[best] && Math.abs(i-center)<Math.abs(best-center)) ? i : best, 0);
    return { rootId: String(root), nodes: topic.nodes.map(([name], i) => ({ id: String(i), data: { label: `${i+1}. ${name}`, callout: true } })),
      edges: topic.edges.map(([from,to]) => ({ id: `${from}:${to}`, source: String(from), target: String(to) })) };
  }, [topic]);
  return <main className="cad-lesson"><div className="cad-graphic neuron-knowledge-host">
    {ribbon && createPortal(tabs, ribbon)}
    <NeuronGraph key={topic.name} className="neuron-knowledge" label={`${topic.name} lesson model`} caption={`${topic.name} · ${nodes.length} lesson steps`}
      nodes={nodes} edges={edges} rootId={rootId} selectedNode={String(selected)} onNode={(_, node) => setSelected(Number(node.id))} commands/>
    </div><aside className="cad-reading">{intro}<h3>Follow the flow</h3><div>
      <p className="mb-3 text-xs text-muted-foreground">Drag to rotate. Select a numbered soma or a step in the lesson. The arrowheads show the direction of the flow.</p>
      <div className="flex flex-wrap gap-2" aria-label="Map steps">{topic.nodes.map(([name], i) => <Button type="button" key={name} size="sm" variant={selected === i ? 'default' : 'outline'} aria-pressed={selected === i} onClick={() => setSelected(i)}>{i + 1}. {name}</Button>)}</div>
      <div className="mt-4 border-l-2 border-primary pl-4" aria-live="polite"><h3 className="font-semibold">{topic.nodes[selected][0]}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{topic.nodes[selected][1]}</p></div>
    </div>
  {children}</aside></main>;
}