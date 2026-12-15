import { useId, useMemo, useState } from 'react';
import { Hand, Minus, Plus, Scan } from 'lucide-react';
import { layoutNeuron, neuronBranch } from '@/lib/neuron-layout';
import { projectNeuron } from '@/lib/neuron-projection';
import { useNeuronCamera } from '@/components/neuron/useNeuronCamera';
import NeuronSoma, { SomaLabels, SomaMaterials } from '@/components/neuron/NeuronSoma';
import NeuronFilaments from '@/components/neuron/NeuronFilaments';
import '@/components/neuron/neuron.css';

function NeuronControls({ view }) {
  return <div className="neuron-controls" role="group" aria-label="Graph view controls">
    <button type="button" aria-label="Zoom in on graph" onClick={() => view.zoom(1.23)}><Plus size={16}/></button>
    <button type="button" aria-label="Zoom out of graph" onClick={() => view.zoom(1 / 1.23)}><Minus size={16}/></button>
    <button type="button" aria-label="Pan graph" aria-pressed={view.pan} onClick={() => view.setPan(value => !value)}><Hand size={15}/></button>
    <button type="button" aria-label="Fit all nodes" onClick={() => view.fit()}><Scan size={16}/></button>
  </div>;
}

export default function NeuronGraph({ nodes, edges, rootId, groups, label = 'Transfer network', className = '', style, mode = 'orbit', directed = true, playing, onInit, zoomOnScroll = false, selectedNode, selectedEdge, onNode, onEdge, interactive = true, commands = false, labelsOnHover = false }) {
  const prefix = useId();
  const [local, setLocal] = useState(null), [hover, setHover] = useState(null);
  const view = useNeuronCamera({ mode, onInit, playing, zoomOnScroll });
  const { host, sheet, size, camera, time, pointer } = view;
  const index = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const labels = useMemo(() => new Map(nodes.map(n => [n.id, n.ariaLabel || n.data?.label || n.id])), [nodes]);
  const model = useMemo(() => layoutNeuron(nodes, edges, rootId, groups), [nodes, edges, rootId, groups]);
  const chosen = selectedNode !== undefined ? selectedNode : local?.kind === 'node' ? local.id : null;
  const route = selectedEdge !== undefined ? selectedEdge : local?.kind === 'edge' ? local.id : null;
  const layer=index.get(chosen)?.data?.layer;
  const branch=useMemo(()=>layer==null?neuronBranch(model,chosen,route):new Set(model.edges.filter(e=>[e.source,e.target].some(id=>index.get(id)?.data?.layer===layer)).map(e=>e.id)),[model,chosen,route,layer,index]);
  const points = size.width > 0 && size.height > 0 ? projectNeuron(model.placed, size, camera, Math.sin(time * Math.PI / 4) * .067, Boolean(groups)) : new Map();
  const ordered = [...points.values()].sort((a,b) => a.z-b.z);
  const command = detail => host.current.dispatchEvent(new CustomEvent('cad-camera', { detail }));
  return <figure ref={host} className={`neuron-view ${className}`} style={style} aria-label={label} data-zoom={Math.round(camera.zoom*100)} data-pan-graph={view.pan}>

    <div hidden>{commands && <><button type="button" data-command="orbit" onClick={() => command('orbit')}/><button type="button" data-command="flow" onClick={() => command('flow')}/></>}<button type="button" data-command="pause" onClick={() => command('pause')}/></div>
    <div className="neuron-sheet" ref={sheet} {...pointer} onPointerLeave={event => { pointer.onPointerLeave(event); setHover(null); }} onPointerOver={e => setHover(e.target.closest('.neuron-soma')?.dataset.id ?? null)} onFocus={e => setHover(e.target.closest('.neuron-soma')?.dataset.id ?? null)} onBlur={() => setHover(null)}>
      <svg viewBox={`0 0 ${size.width || 1} ${size.height || 1}`} aria-label={label}>
        <SomaMaterials prefix={prefix}/>
        <NeuronFilaments edges={model.edges} points={points} width={size.width} active={branch} time={time} labels={labels} directed={directed} labelsOnHover={labelsOnHover} onEdge={onEdge ? (event, edge) => { setLocal({ kind: 'edge', id: edge.id }); onEdge(event, edge); } : undefined}/>
        {ordered.map(p => <NeuronSoma key={p.id} node={index.get(p.id)} point={p} prefix={prefix} selected={chosen===p.id || (layer!=null && index.get(p.id)?.data?.layer===layer)} activate={interactive ? event => { setLocal({ kind: 'node', id: p.id }); onNode?.(event, index.get(p.id)); } : undefined}/>)}
        <SomaLabels nodes={nodes} points={points} selected={chosen} hover={hover} size={size}/>
      </svg>
      {!nodes.length && <div className="neuron-empty">No nodes to display.</div>}
    </div>
    <NeuronControls view={view}/>
  </figure>;
}