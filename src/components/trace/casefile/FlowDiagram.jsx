import { flowStages, flowValue, nativeAmount } from '@/lib/case-flow-display';

const trim = (value, size) => value.length > size ? `${value.slice(0, size - 1)}…` : value;
const keyClick = handler => event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handler(event); } };
const columns = [12, 265, 518, 771, 1024];
const w = 144, h = 76, step = 87;

export default function FlowDiagram({ model, animate, onNode, onLink, onPeek, onLeave }) {
  const bands = flowStages.map((_, column) => model.nodes.filter(node => node.column === column));
  const spots = new Map();
  const gaps = columns.slice(1).map((_, i) => model.links.filter(link => bands[i].some(node => node.id === link.from)));
  const height = Math.max(382, ...bands.map(band => band.length * step + 38), ...gaps.map(gap => gap.length * 43 + 38));
  bands.forEach((band, col) => band.forEach((node, i) => spots.set(node.id, { x: columns[col], y: (height - band.length * step) / 2 + i * step + 19 })));
  return <>
    <svg className="cf-priced-svg" viewBox={`0 0 1180 ${height}`} aria-label="Money flow from sources to destinations" data-animate={animate || undefined}>
      {flowStages.map((stage, i) => <text key={stage} className="cf-flow-stage" x={columns[i]} y="19">{stage}</text>)}
      {gaps.flatMap((gap, col) => [...gap].sort((a, b) => (spots.get(a.from).y + spots.get(a.to).y) - (spots.get(b.from).y + spots.get(b.to).y)).map((link, i) => {
        const from = spots.get(link.from), to = spots.get(link.to), x1 = from.x + w, x2 = to.x, mid = (x1 + x2) / 2;
        const y1 = from.y + h / 2, y2 = to.y + h / 2, y = (height - gap.length * 43) / 2 + i * 43 + 26;
        const d = `M${x1} ${y1} C${x1 + 30} ${y1}, ${mid - 48} ${y}, ${mid} ${y} S${x2 - 30} ${y2}, ${x2} ${y2}`;
        return <g key={link.id} className="cf-flow-edge" data-state={link.state} data-future={link.future || undefined} data-highlight={link.highlighted || undefined} role="button" tabIndex={0} aria-label={`${link.label}: ${flowValue(link)}, ${nativeAmount(link.rows)}`}
          onPointerEnter={event => event.pointerType === 'mouse' && onPeek(link, event)} onPointerLeave={onLeave} onFocus={event => onPeek(link, event)} onBlur={onLeave}
          onClick={event => onLink(link, event)} onKeyDown={keyClick(event => onLink(link, event))}>
          <title>{link.label}</title><path d={d} className="cf-flow-stroke" strokeWidth={link.width} /><path d={d} className="cf-flow-hit" />
          <rect x={mid - 49} y={y - 18} width="98" height="36" rx="7" className="cf-flow-label-bg" />
          <text x={mid} y={y - 1} textAnchor="middle" className="cf-flow-value">{flowValue(link)}</text>
          <text x={mid} y={y + 12} textAnchor="middle" className="cf-flow-native">{trim(nativeAmount(link.rows), 17)}</text>
        </g>;
      }))}
      {model.nodes.map(node => {
        const { x, y } = spots.get(node.id);
        return <g key={node.id} className="cf-flow-node" data-state={node.state} data-future={node.future || undefined} data-highlight={node.highlighted || undefined} role="button" tabIndex={0} aria-label={`${node.label}: ${flowValue(node)}. ${node.sub}. Open evidence.`} onClick={() => onNode(node)} onKeyDown={keyClick(() => onNode(node))}>
          <title>{node.label} · {node.sub}</title><rect x={x} y={y} width={w} height={h} rx="10" />
          <text x={x + 9} y={y + 18} className="cf-flow-name">{trim(node.label, 21)}</text><text x={x + 9} y={y + 40} className="cf-flow-node-value">{flowValue(node)}</text>
          <text x={x + 9} y={y + 55} className="cf-flow-native">{trim(nativeAmount(node.rows), 22)}</text><text x={x + 9} y={y + 69} className="cf-flow-native">{trim(node.sub, 24)}</text>
        </g>;
      })}
    </svg>
    <div className="cf-flow-mobile" data-animate={animate || undefined}>{bands.map((band, i) => <div key={flowStages[i]}><h3>{flowStages[i]}</h3><div className="cf-mobile-nodes">{band.map(node => <button key={node.id} type="button" data-state={node.state} data-future={node.future || undefined} data-highlight={node.highlighted || undefined} onClick={() => onNode(node)}><span>{node.label}</span><strong>{flowValue(node)}</strong><small>{[nativeAmount(node.rows), node.sub].filter(Boolean).join(' · ')}</small></button>)}</div>
      {gaps[i]?.map(link => <button type="button" key={link.id} className="cf-mobile-edge" data-state={link.state} data-future={link.future || undefined} data-highlight={link.highlighted || undefined} onClick={event => onLink(link, event, true)}><i aria-hidden="true" style={{ width: `${link.width}px` }}/><span>{link.label}<small>{nativeAmount(link.rows)}</small></span><strong>{flowValue(link)}</strong></button>)}
    </div>)}</div>
  </>;
}