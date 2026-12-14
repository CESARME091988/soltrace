import { useState } from 'react';
import { formatUsd } from '@/lib/trace-insights';

const TONES = { bridge: '#9945ff', cex: '#f5b942', wallet: '#38bdf8', other: '#64748b' };
const W = 520;
const H = 300;
const TOP = 26;
const BOTTOM = 10;
const GAP = 6;
const X0 = 118;
const X1 = 368;
const NODE_W = 10;

// Value that left the subject wallet, grouped by destination. Band width is USD;
// selecting a band asks the table for that destination's transfers.
export default function ValueSankey({ analytics, onSelect, thumbnail = false }) {
  const [hover, setHover] = useState(null);
  const groups = (analytics?.destinations ?? []).filter(group => group.usd > 0);
  if (!groups.length) return <p className="doc-line">No priced outgoing value to group by destination.</p>;
  const total = groups.reduce((sum, group) => sum + group.usd, 0) || 1;
  const usable = H - TOP - BOTTOM - GAP * (groups.length - 1);
  let cursor = TOP;
  const bands = groups.map(group => {
    const height = Math.max(3, (group.usd / total) * usable);
    const band = { group, y: cursor, h: height };
    cursor += height + GAP;
    return band;
  });
  const xm = (X0 + X1) / 2;

  return <section className="vm-panel-card">
    <header className="vm-panel-head">
      <h4>Where the value went</h4>
      <span className="vm-note">{thumbnail ? 'USD by destination' : 'Select a band to filter the table'}</span>
    </header>
    <svg className="vm-sankey" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Outgoing value by destination, ${formatUsd(total)} in total`}>
      <rect x={X0 - NODE_W} y={TOP} width={NODE_W} height={cursor - GAP - TOP} rx="3" fill="#14e8b5" opacity="0.55" />
      <text x={X0 - NODE_W} y={TOP - 9} className="vm-sankey-cap">Subject</text>
      {bands.map(band => {
        const tone = TONES[band.group.kind] ?? TONES.other;
        const active = hover === band.group.id;
        return <g
          key={band.group.id}
          className="vm-sankey-band"
          data-active={active}
          role="button"
          tabIndex={0}
          aria-label={`${band.group.label}, ${formatUsd(band.group.usd)}`}
          onMouseEnter={() => setHover(band.group.id)}
          onMouseLeave={() => setHover(null)}
          onFocus={() => setHover(band.group.id)}
          onBlur={() => setHover(null)}
          onClick={() => onSelect?.(band.group)}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect?.(band.group); } }}
        >
          <path
            d={`M${X0},${band.y} C${xm},${band.y} ${xm},${band.y} ${X1},${band.y} L${X1},${band.y + band.h} C${xm},${band.y + band.h} ${xm},${band.y + band.h} ${X0},${band.y + band.h} Z`}
            fill={tone}
            opacity={active ? 0.72 : 0.4}
          />
          <rect x={X1} y={band.y} width={NODE_W} height={band.h} rx="3" fill={tone} />
          <text x={X1 + NODE_W + 8} y={band.y + Math.min(band.h, 22) / 2 + 4} className="vm-sankey-label">{band.group.label}</text>
          <text x={X1 + NODE_W + 8} y={band.y + Math.min(band.h, 22) / 2 + 16} className="vm-sankey-usd">{formatUsd(band.group.usd)}</text>
        </g>;
      })}
    </svg>
  </section>;
}