import { useState } from 'react';
import { formatUsd } from '@/lib/trace-insights';

const stamp = seconds => `${new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const bucketLabel = seconds => (seconds < 3600
  ? `${Math.round(seconds / 60)} min`
  : seconds < 86400 ? `${Math.round(seconds / 3600)} h` : '1 day');
const axisTime = (seconds, step) => {
  const iso = new Date(seconds * 1000).toISOString();
  return step >= 86400 ? iso.slice(5, 10) : `${iso.slice(5, 10)} ${iso.slice(11, 16)}`;
};
const compactUsd = value => {
  if (!(value > 0)) return '$0';
  if (value >= 1e9) return `$${(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(value >= 1e4 ? 0 : 1)}K`;
  return `$${Math.round(value)}`;
};

const W = 880;
const H = 250;
const LEFT = 46;
const RIGHT = 12;
const TOP = 12;
const BOTTOM = 26;
const PLOT_W = W - LEFT - RIGHT;
const PLOT_H = H - TOP - BOTTOM;

// Inflow and outflow per time bucket on a USD axis. Log is the default so a
// single large transfer does not flatten the rest of the trace.
export default function ValueOverTime({ analytics }) {
  const [hover, setHover] = useState(null);
  const [scale, setScale] = useState('log');
  const points = analytics?.buckets?.points ?? [];
  if (!points.length) return null;
  const step = analytics.buckets.seconds;
  const log = scale === 'log';
  const max = Math.max(...points.map(point => Math.max(point.in, point.out)), 1);
  const height = value => {
    if (!(value > 0)) return 0;
    return log ? Math.log10(1 + value) / Math.log10(1 + max) : value / max;
  };
  const ticks = (() => {
    if (!log) return [0, max / 2, max];
    const list = [];
    for (let exponent = 0; 10 ** exponent <= max * 1.0001 && list.length < 8; exponent += 1) list.push(10 ** exponent);
    if (list.length < 2) list.push(max);
    else if (list[list.length - 1] < max / 2) list.push(max);
    return list;
  })();
  const slot = PLOT_W / points.length;
  const barW = Math.max(1, Math.min(14, slot * 0.34));
  const labelEvery = Math.max(1, Math.ceil(points.length / 5));
  const active = hover != null ? points[hover] : null;

  return <section className="vm-panel-card">
    <header className="vm-panel-head">
      <h4>Value over time</h4>
      <span className="vm-note">USD per {bucketLabel(step)} bucket · inflow vs outflow</span>
      <span className="vm-scale" role="group" aria-label="Value axis scale">
        {[['log', 'Log'], ['linear', 'Linear']].map(([value, label]) => <button
          key={value}
          type="button"
          className="st-btn-quiet"
          aria-pressed={scale === value}
          onClick={() => setScale(value)}
        >{label}</button>)}
      </span>
    </header>
    <svg className="vm-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Inflow and outflow over time, ${formatUsd(max)} at the peak, ${log ? 'logarithmic' : 'linear'} scale`}>
      {ticks.map(tick => {
        const y = TOP + PLOT_H - height(tick) * PLOT_H;
        return <g key={tick}>
          <line className="vm-chart-grid" x1={LEFT} x2={LEFT + PLOT_W} y1={y} y2={y}/>
          <text className="vm-chart-tick" x={LEFT - 6} y={y + 3} textAnchor="end">{compactUsd(tick)}</text>
        </g>;
      })}
      <line className="vm-chart-axis" x1={LEFT} x2={LEFT + PLOT_W} y1={TOP + PLOT_H} y2={TOP + PLOT_H}/>
      {points.map((point, index) => {
        const x = LEFT + index * slot;
        const inH = height(point.in) * PLOT_H;
        const outH = height(point.out) * PLOT_H;
        const filled = point.in > 0 || point.out > 0;
        return <g key={point.t} className="vm-chart-bucket" data-active={index === hover}>
          {index === hover && <rect className="vm-chart-guide" x={x} y={TOP} width={slot} height={PLOT_H}/>}
          {point.in > 0 && <rect x={x + slot / 2 - barW - 0.5} y={TOP + PLOT_H - inH} width={barW} height={Math.max(1, inH)} rx="1" fill="#14e8b5" opacity="0.85"/>}
          {point.out > 0 && <rect x={x + slot / 2 + 0.5} y={TOP + PLOT_H - outH} width={barW} height={Math.max(1, outH)} rx="1" fill="#f05268" opacity="0.85"/>}
          {point.bridge > 0 && <circle cx={x + slot / 2} cy={TOP + 4} r="2.2" fill="#9945ff"/>}
          {/* Only a bucket that holds a transfer answers the pointer, so the
              readout never claims a bucket nobody hovered. */}
          {filled && <rect className="vm-chart-hit" x={x} y={TOP} width={Math.max(1, slot)} height={PLOT_H}
            onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(current => (current === index ? null : current))}/>}
        </g>;
      })}
      {points.map((point, index) => {
        if (index % labelEvery !== 0 && index !== points.length - 1) return null;
        const last = index === points.length - 1;
        return <text key={`t${point.t}`} className="vm-chart-tick" y={H - 8}
          x={last ? LEFT + PLOT_W : index === 0 ? LEFT : LEFT + index * slot + slot / 2}
          textAnchor={last ? 'end' : index === 0 ? 'start' : 'middle'}>{axisTime(point.t, step)}</text>;
      })}
    </svg>
    <div className="vm-tl-readout">
      {active && <>
        <span>{stamp(active.t)}</span>
        <span>In {formatUsd(active.in)}</span>
        <span>Out {formatUsd(active.out)}</span>
        {active.top && <span>Top token {active.top}</span>}
      </>}
    </div>
  </section>;
}