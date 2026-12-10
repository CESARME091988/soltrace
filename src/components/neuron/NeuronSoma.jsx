const pigments={source:['#f0fff5','#7dffa8','#26836a'],hub:['#efffff','#7ee7ff','#397991'],leaf:['#dcfaff','#7ee7ff','#407994'],program:['#faf4ff','#c7a8ff','#755ea1'],mint:['#fff6d9','#ffda88','#968051']};

export function SomaMaterials({ prefix }) {
  return <defs>{Object.entries(pigments).map(([name,[,color]])=><radialGradient key={name} id={`${prefix}-glow-${name}`}><stop stopColor={color} stopOpacity=".55"/><stop offset=".45" stopColor={color} stopOpacity=".19"/><stop offset="1" stopColor={color} stopOpacity="0"/></radialGradient>)}{Object.entries(pigments).map(([name, [light, mid, shade]]) => <radialGradient id={`${prefix}-${name}`} key={name} cx="33%" cy="28%" r="72%"><stop stopColor={light}/><stop offset=".56" stopColor={mid}/><stop offset="1" stopColor={shade}/></radialGradient>)}</defs>;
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
  const tone=selected?'source':['program','mint'].includes(node.data?.type)?node.data.type:point.tone;
  const r=point.radius*(selected?1.32:1);
  return <g className="neuron-hit neuron-soma" data-id={node.id} transform={`translate(${point.x},${point.y})`} role={activate ? 'button' : undefined} tabIndex={activate ? 0 : undefined} aria-label={label} aria-pressed={activate ? selected : undefined}
    onClick={event => graphActivate(event, activate)} onKeyDown={event => graphActivate(event, activate)}>
    <title>{label}</title>
    <circle r={Math.max(r + 5, 13)} fill="transparent" className="neuron-focus" />
    <circle pointerEvents="none" r={r*3.15} fill={`url(#${prefix}-glow-${tone})`}/><circle pointerEvents="none" r={r} fill={`url(#${prefix}-${tone})`}/>
  </g>;
}

export function SomaLabels({ nodes, points, selected, hover, size }) {
  const used = [];
  const priority = node => node.id === selected || node.id === hover ? 0 : points.get(node.id)?.tone === 'source' ? 1 : 2;
  return <g aria-hidden="true" pointerEvents="none">{nodes.filter(n => points.has(n.id)).sort((a,b) => priority(a)-priority(b)).map(node => {
    const p=points.get(node.id), label=String(node.data?.calloutLabel || node.data?.label || '');
    const layerOn=node.data?.layer!=null && String(node.data.layer)===selected;
    if (!label || (p.tone === 'leaf' && !node.data?.hub && !layerOn && priority(node) !== 0)) return null;
    const max = size.width < 420 ? 16 : 26;
    const text = label.length > max ? `${label.slice(0, max - 1)}…` : label;
    const w = Math.max(26, text.length * 6.4 + 12), h = 20;
    const r = p.radius + 5;
    const candidates = [[p.x - w / 2, p.y + r], [p.x - w / 2, p.y - r - h], [p.x + r, p.y - h / 2], [p.x - r - w, p.y - h / 2], [p.x - w / 2, p.y + r + h + 1], [p.x - w / 2, p.y - r - 2*h - 1]].map(([x,y]) => [Math.max(3, Math.min(size.width - w - 3, x)), Math.max(3, Math.min(size.height - h - 3, y))]);
    const [x,y] = candidates.find(([x,y]) => used.every(([a,b,c]) => x+w+3<a || x>a+c+3 || y+h+2<b || y>b+h+2)) || candidates[0];
    used.push([x,y,w]);
    return <g key={node.id}><text className="neuron-label" data-tone={node.data?.labelTone} x={x+w/2} y={y+h/2} dominantBaseline="central" textAnchor="middle">{text}</text></g>;
  })}</g>;
}