export default function TraceHistory({ days }) {
  const max = Math.max(...days.map(day => day.count));
  const peak = days.reduce((best, day) => day.count > best.count ? day : best, days[0]);
  return <>
    <div className="doc-bars" role="img" aria-label={`Transfers per day from ${days[0].day} to ${days.at(-1).day}. Peak ${peak.count} transfers on ${peak.day}.`}>
      {days.map(day => <div className="doc-bar" key={day.day} title={`${day.day} · ${day.count} transfers`}>
        <span style={{ height: `${Math.max(4, Math.round(day.count / max * 100))}%` }} />
      </div>)}
    </div>
    <div className="doc-bars-axis" aria-hidden="true"><span>{days[0].day}</span><span>{days.at(-1).day}</span></div>
    <p className="doc-line">{days.length} active {days.length === 1 ? 'day' : 'days'} · peak {peak.count} {peak.count === 1 ? 'transfer' : 'transfers'} on {peak.day}.</p>
  </>;
}