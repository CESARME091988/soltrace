import { formatUsd } from '@/lib/trace-insights';

const COLORS = ['#14e8b5', '#38bdf8', '#9945ff', '#f5b942', '#f05268', '#64748b'];
const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Share of priced value by token, symbols resolved from token metadata.
export default function TokenMix({ analytics }) {
  const tokens = (analytics?.tokens ?? []).filter(token => token.usd > 0);
  if (!tokens.length) return null;
  const total = tokens.reduce((sum, token) => sum + token.usd, 0) || 1;
  const others = tokens.slice(5).reduce((sum, token) => sum + token.usd, 0);
  const slices = [...tokens.slice(0, 5), ...(others > 0 ? [{ symbol: 'Others', usd: others, count: 0 }] : [])];
  let offset = 0;
  const arcs = slices.map((slice, index) => {
    const length = (slice.usd / total) * CIRCUMFERENCE;
    const arc = { slice, color: COLORS[index % COLORS.length], dash: `${Math.max(0, length - 2)} ${CIRCUMFERENCE}`, offset };
    offset += length;
    return arc;
  });

  return <section className="vm-panel-card">
    <header className="vm-panel-head">
      <h4>Token mix</h4>
      <span className="vm-note">Share of priced value</span>
    </header>
    <div className="vm-donut-wrap">
      <svg className="vm-donut" viewBox="0 0 140 140" role="img" aria-label={`Value share across ${slices.length} tokens`}>
        <circle cx="70" cy="70" r={RADIUS} fill="none" stroke="#1b2739" strokeWidth="16" />
        {arcs.map(arc => <circle
          key={arc.slice.symbol}
          cx="70"
          cy="70"
          r={RADIUS}
          fill="none"
          stroke={arc.color}
          strokeWidth="16"
          strokeDasharray={arc.dash}
          strokeDashoffset={-arc.offset}
          transform="rotate(-90 70 70)"
        />)}
      </svg>
      <ul className="vm-donut-legend">
        {arcs.map(arc => <li key={arc.slice.symbol} title={arc.slice.name ? `${arc.slice.name} (${arc.slice.symbol})` : arc.slice.symbol}>
          <i style={{ background: arc.color }} aria-hidden="true" />
          <span>{arc.slice.symbol}</span>
          <b>{formatUsd(arc.slice.usd)}</b>
          <em>{Math.round((arc.slice.usd / total) * 100)}%</em>
        </li>)}
      </ul>
    </div>
  </section>;
}