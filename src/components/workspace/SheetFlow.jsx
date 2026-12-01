import { useMemo } from 'react';
import { ReactFlow } from '@xyflow/react';

// Decorate display records only: inspection, publishing and exports retain plain-text labels.
export default function SheetFlow({ nodes, edges, rootId, ...props }) {
  const sheetNodes = useMemo(() => {
    const degree = new Map();
    for (const { source, target } of edges) for (const id of [source, target]) degree.set(id, (degree.get(id) || 0) + 1);
    return nodes.map(n => ({ ...n,
      className: `${n.className || ''} sheet-${n.id === rootId ? 'root' : degree.get(n.id) > 1 ? 'hub' : 'leaf'}`,
      ariaLabel: n.ariaLabel || n.data.label,
      data: { ...n.data, label: <span className="sheet-node-label">{n.data.label}</span> },
    }));
  }, [nodes, edges, rootId]);
  const sheetEdges = useMemo(() => edges.map(e => ({ ...e, style: { ...e.style, stroke: '#8b97a6', strokeWidth: 1.5 }, markerEnd: e.markerEnd && { ...e.markerEnd, color: '#8b97a6' } })), [edges]);
  return <ReactFlow {...props} className="sheet-flow" colorMode="light" nodes={sheetNodes} edges={sheetEdges} />;
}