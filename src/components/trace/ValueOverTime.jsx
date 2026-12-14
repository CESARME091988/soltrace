import { useState } from 'react';
import { formatUsd } from '@/lib/trace-insights';

const stamp = seconds => `${new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const bucketLabel = seconds => (seconds < 3600
  ? `${Math.round(seconds / 60)} min`
  : seconds < 86400 ? `${Math.round(seconds / 3600)} h` : '1 day');

// Inflow and outflow per time bucket, with a marker on buckets that carried a
// bridge exit. Hovering reads out the time, the USD and the top token.
export default function ValueOverTime({ analytics }) {
  const [hover, setHover] = useState(null);
  const points = analytics?.buckets?.points ?? [];
  if (!points.length) return null;
  const max = Math.max(...points.map(point => Math.max(point.in, point.out)), 1);
  const active = hover != null ? points[hover] : null;

  return <section className="vm-panel-card">
    <header className="vm-panel-head">
      <h4>Value over time</h4>
      <span className="vm-note">USD per {bucketLabel(analytics.buckets.seconds)} bucket · inflow vs outflow</span>
    </header>
    <div className="vm-timeline" onMouseLeave={() => setHover(null)}>
      {points.map((point, index) => <button
        type="button"
        key={point.t}
        className="vm-tl-bucket"
        data-active={index === hover}
        onMouseEnter={() => setHover(index)}
        onFocus={() => setHover(index)}
        aria-label={`${stamp(point.t)}: ${formatUsd(point.in)} in, ${formatUsd(point.out)} out${point.bridge ? `, ${formatUsd(point.bridge)} to bridges` : ''}`}
      >
        <span className="vm-tl-bars" aria-hidden="true">
          <i data-side="in" style={{ height: `${(point.in / max) * 100}%` }} />
          <i data-side="out" style={{ height: `${(point.out / max) * 100}%` }} />
        </span>
        {point.bridge > 0 && <span className="vm-tl-marker" aria-hidden="true" />}
      </button>)}
    </div>
    <div className="vm-tl-readout">
      {active ? <>
        <span>{stamp(active.t)}</span>
        <span>In {formatUsd(active.in)}</span>
        <span>Out {formatUsd(active.out)}</span>
        <span>{active.top ? `Top token ${active.top}` : 'No transfer in this bucket'}</span>
      </> : <span>Hover a bar for the time, USD and top token.</span>}
    </div>
  </section>;
}