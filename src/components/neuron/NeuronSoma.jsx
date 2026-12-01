const pigments = { source: ['#52ad7b', '#1f8a52', '#156140', '#76b995'], hub: ['#8176d1', '#5b4db8', '#43378a', '#978bdb'], leaf: ['#b8c3ce', '#8b97a6', '#687888', '#cad3db'] };

export function SomaMaterials({ prefix }) {
  return <defs>{Object.entries(pigments).map(([name, [light, mid, shade]]) => <radialGradient id={`${prefix}-${name}`} key={name} cx="33%" cy="28%" r="72%"><stop stopColor={light}/><stop offset=".56" stopColor={mid}/><stop offset="1" stopColor={shade}/></radialGradient>)}</defs>;
}

export function graphActivate(event, callback) {
  if (event.type === 'keydown') {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat) return;
    event.preventDefault(); event.stopPropagation();
  }
  callback?.(event);
}

export default function NeuronSoma({ node, point, prefix, selected, activate }) {
  const label = node.ariaLabel || node.data?.label || node.id;
  const r = point.radius * (selected ? 1.15 : 1);
  return <g className="neuron-hit neuron-soma" data-id={node.id} transform={`translate(${point.x},${point.y})`} role={activate ? 'button' : undefined} tabIndex={activate ? 0 : undefined} aria-label={label} aria-pressed={activate ? selected : undefined}
    onClick={event => graphActivate(event, activate)} onKeyDown={event => graphActivate(event, activate)}>
    <title>{label}</title>
    <circle r={Math.max(r + 5, 13)} fill="transparent" className="neuron-focus" />
    <circle pointerEvents="none" r={r} fill={`url(#${prefix}-${point.tone})`} stroke={pigments[point.tone][3]} strokeWidth=".85"/>
  </g>;
}

export function SomaLabels({ nodes, points, selected, hover, size }) {
  const used = [];
  const priority = node => node.id === selected || node.id === hover ? 0 : points.get(node.id)?.tone === 'source' ? 1 : 2;
  return <g aria-hidden="true" pointerEvents="none">{nodes.filter(n => points.has(n.id)).sort((a,b) => priority(a)-priority(b)).map(node => {
    const p = points.get(node.id), label = String(node.data?.label || '');
    if (!label || (p.tone === 'leaf' && !node.data?.callout && priority(node) !== 0)) return null;
    const max = size.width < 420 ? 16 : 26;
    const text = label.length > max ? `${label.slice(0, max - 1)}…` : label;
    const w = Math.max(26, text.length * 6.4 + 12), h = 20;
    const r = p.radius + 5;
    const candidates = [[p.x - w / 2, p.y + r], [p.x - w / 2, p.y - r - h], [p.x + r, p.y - h / 2], [p.x - r - w, p.y - h / 2], [p.x - w / 2, p.y + r + h + 1], [p.x - w / 2, p.y - r - 2*h - 1]].map(([x,y]) => [Math.max(3, Math.min(size.width - w - 3, x)), Math.max(3, Math.min(size.height - h - 3, y))]);
    const [x,y] = candidates.find(([x,y]) => used.every(([a,b,c]) => x+w+3<a || x>a+c+3 || y+h+2<b || y>b+h+2)) || candidates[0];
    used.push([x,y,w]);
    return <g key={node.id}><path d={`M${p.x},${p.y}L${x+w/2},${y+h/2}`} stroke="#c2ccd5" strokeWidth=".6"/><rect className="neuron-chip" x={x} y={y} width={w} height={h} rx="2"/><text className="neuron-label" x={x+w/2} y={y+h/2} dominantBaseline="central" textAnchor="middle">{text}</text></g>;
  })}</g>;
}