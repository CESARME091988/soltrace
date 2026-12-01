import { filament } from '@/lib/neuron-projection';
import { graphActivate } from '@/components/neuron/NeuronSoma';

export default function NeuronFilaments({ edges, points, width, active, time, onEdge, labels, directed }) {
  const routes = new Set(edges.map(edge => `${edge.source}\u0000${edge.target}`));
  return <g>{edges.map((edge, i) => {
    const a = points.get(edge.source), b = points.get(edge.target);
    if (!a || !b) return null;
    const reciprocal = routes.has(`${edge.target}\u0000${edge.source}`);
    const { line, ribbon, point } = filament(a, b, reciprocal ? 0 : i, width);
    const selected = active.has(edge.id);
    const color = selected ? '#1f8a52' : '#7d8b9c';
    const pulse = selected ? point((time * .31 + i * .18) % 1) : null;
    const head = directed && Math.hypot(a.x - b.x, a.y - b.y) > 34 ? point(.69) : null;
    const before = head && point(.62);
    const angle = head && Math.atan2(head.y - before.y, head.x - before.x) * 180 / Math.PI;
    const label = edge.ariaLabel || `${labels.get(edge.source)} ${directed ? 'to' : 'and'} ${labels.get(edge.target)}`;
    return <g key={edge.id}>
      <path d={ribbon} fill={color} opacity={selected ? 1 : .82} />
      {head && <path d="M-3,-2.25 L2,0 L-3,2.25Z" transform={`translate(${head.x},${head.y}) rotate(${angle})`} fill={color}/>}
      {pulse && <circle cx={pulse.x} cy={pulse.y} r="2.2" fill={color} opacity=".55"/>}
      {onEdge && <path data-id={edge.id} d={line} className="neuron-edge-hit neuron-hit" role="button" tabIndex={0} aria-label={label} aria-pressed={selected}
        onClick={event => graphActivate(event, e => onEdge(e, edge))} onKeyDown={event => graphActivate(event, e => onEdge(e, edge))}><title>{label}</title></path>}
    </g>;
  })}</g>;
}