import { useState } from 'react';
import { formatUsd } from '@/lib/trace-insights';
import { shortAddress } from '@/lib/value-moved-analytics';

const TONES = { bridge: '#9945ff', cex: '#f5b942', wallet: '#38bdf8', other: '#64748b' };
const W = 640;
const H = 300;
const TOP = 26;
const BOTTOM = 14;
const GAP = 6;
const X0 = 96;
const X1 = 300;
const NODE_W = 10;
const MIN_LABEL_GAP = 27;
const MIN_SHARE = 0.03;

const bandLabel = label => {
  const text = String(label ?? '');
  if (text.length > 18 && !text.includes(' ')) return shortAddress(text);
  return text.length > 28 ? `${text.slice(0, 27)}…` : text;
};

// Value that left the subject wallet, grouped by destination. Bands under 3% of
// the total fold into one Other band, so every label stays readable. Selecting a
// band asks the table for that destination's transfers.
export default function ValueSankey({ analytics, onSelect, thumbnail = false }) {
  const [hover, setHover] = useState(null);
  const all = (analytics?.destinations ?? []).filter(group => group.usd > 0);
  if (!all.length) return <p className="doc-line">No priced outgoing value to group by destination.</p>;
  const total = all.reduce((sum, group) => sum + group.usd, 0) || 1;
  const big = all.filter(group => group.usd / total >= MIN_SHARE);
  const small = all.filter(group => group.usd / total < MIN_SHARE);
  const groups = [...big].sort((a, b) => b.usd - a.usd);
  if (small.length) {
    groups.push({
      id: 'other',
      label: `Other (${small.length})`,
      kind: 'other',
      usd: small.reduce((sum, group) => sum + group.usd, 0),
      count: small.reduce((sum, group) => sum + (group.count ?? 0), 0),
      addresses: small.flatMap(group => group.addresses ?? []).slice(0, 60),
    });
  }

  const usable = H - TOP - BOTTOM - GAP * (groups.length - 1);
  let cursor = TOP;
  const bands = groups.map(group => {
    const height = Math.max(3, (group.usd / total) * usable);
    const band = { group, y: cursor, h: height };
    cursor += height + GAP;
    return band;
  });
  // Labels sit outside the bands; a second pass pushes each one below the one
  // before it so two labels never overlap.
  const labels = bands
    .map(band => ({ band, y: band.y + band.h / 2 }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i += 1) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + MIN_LABEL_GAP);
  const overflow = labels.length ? labels[labels.length - 1].y - (H - BOTTOM - 4) : 0;
  if (overflow > 0) for (const label of labels) label.y -= overflow;
  const underflow = labels.length ? TOP + 6 - labels[0].y : 0;
  if (underflow > 0) for (const label of labels) label.y += underflow;
  const xm = (X0 + X1) / 2;

  return <section className="vm-panel-card">
    <header className="vm-panel-head">
      <h4>Where the value went</h4>
      <span className="vm-note">{thumbnail ? 'USD by destination' : 'Select a band to focus that wallet in the money flow'}</span>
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
        </g>;
      })}
      {labels.map(({ band, y }) => {
        const anchorY = band.y + band.h / 2;
        return <g key={`label:${band.group.id}`} pointerEvents="none">
          {Math.abs(y - anchorY) > 1 && <path className="vm-sankey-leader" d={`M${X1 + NODE_W},${anchorY} L${X1 + NODE_W + 6},${y}`}/>}
          <text x={X1 + NODE_W + 10} y={y - 2} className="vm-sankey-label">{bandLabel(band.group.label)}</text>
          <text x={X1 + NODE_W + 10} y={y + 12} className="vm-sankey-usd">{formatUsd(band.group.usd)}</text>
        </g>;
      })}
    </svg>
  </section>;
}