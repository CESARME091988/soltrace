import NeuronGraph from '@/components/neuron/NeuronGraph';

// Existing trace data and inspector callbacks are independent from the renderer.
export default function SheetFlow({ nodes, edges, rootId, 'aria-label': label, caption, style, zoomOnScroll, edgesFocusable, onNodeClick, onEdgeClick, selectedNode, selectedEdge }) {
  return <NeuronGraph className="neuron-inline" nodes={nodes} edges={edges} rootId={rootId} label={label} caption={caption} style={style}
    zoomOnScroll={zoomOnScroll} onNode={onNodeClick} onEdge={edgesFocusable !== false ? onEdgeClick : undefined}
    selectedNode={selectedNode} selectedEdge={selectedEdge} commands />;
}