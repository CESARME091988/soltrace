import { useMemo, useState } from 'react';
import { evidenceRows, minuteBuckets, usd } from '@/lib/case-flow-display';
import { timeText } from '@/lib/trace-time';

export default function FlowTimeStrip({ rows, routes, onSelect }) {
  const [picked, setPicked] = useState(null);
  const [hover, setHover] = useState(null);
  const buckets = useMemo(() => minuteBuckets(rows, routes), [rows, routes]);
  const allRoutes = [...new Set(buckets.flatMap(bucket => [...bucket.routes.keys()]))].sort();
  const max = Math.max(1, ...buckets.map(bucket => bucket.total));
  const active = buckets.find(bucket => bucket.time === (hover ?? picked));
  return <section className="cf-flow-time" aria-label="Outbound value over time">
    <header><div><h3>Outbound value over time</h3><small>Historical USD by exit route · UTC · active minutes only</small></div><div className="cf-time-routes">{allRoutes.map((route, i) => <span key={route} data-route={i % 5}>{route}</span>)}</div></header>
    {!buckets.length ? <p className="cf-empty">No outbound legs with a historical price in the flow yet.</p> : <>
      <div className="cf-time-bars" onMouseLeave={() => setHover(null)}>{buckets.map(bucket => <button key={bucket.time} type="button" onMouseEnter={() => setHover(bucket.time)} onFocus={() => setHover(bucket.time)} onBlur={() => setHover(null)} onClick={() => setPicked(picked === bucket.time ? null : bucket.time)}
        aria-pressed={picked === bucket.time} aria-label={`${timeText(bucket.time, 'utc')}, ${usd(bucket.total)}`}>
        {[...bucket.routes].sort(([a], [b]) => a.localeCompare(b)).map(([route, value]) => <i key={route} data-route={allRoutes.indexOf(route) % 5} style={{ height: `${100 * value / max}%` }}/>)}</button>)}</div>
      <div className="cf-time-axis"><span>{timeText(buckets[0].time, 'utc')}</span>{buckets.length > 1 && <span>{timeText(buckets.at(-1).time, 'utc')}</span>}</div>
      {active && <div className="cf-time-detail"><strong>{timeText(active.time, 'utc')} · {usd(active.total)} · {active.rows.length} legs</strong>
        {evidenceRows(active.rows).slice(0, 4).map(row => <p key={row.key}>{row.route} · {row.amount} · {usd(row.usd)}</p>)}
        {active.rows.length > 4 && picked !== active.time && <small>Select this minute to open all {active.rows.length} legs.</small>}
        {picked === active.time && <button type="button" className="st-btn-quiet" onClick={() => onSelect({ id: `minute:${active.time}`, label: `Outbound at ${timeText(active.time, 'utc')}`, rows: active.rows, value: active.total, sub: 'Priced movement' })}>Open all legs</button>}
      </div>}
    </>}
  </section>;
}