export default function TraceHistory({ days, selected, onSelect }) {
  const max = Math.max(...days.map(day => day.count));
  const peak = days.reduce((best, day) => day.count > best.count ? day : best, days[0]);
  return <>
    <p className="doc-line">Choose a bar to filter the report by UTC day. <button type="button" className="underline" disabled={!selected} onClick={() => onSelect(null)}>Show all dates</button></p>
    <div className="doc-bars" role="group" aria-label={`Transfers per day from ${days[0].day} to ${days.at(-1).day}. Peak ${peak.count} transfers on ${peak.day}.`}>
      {days.map(day => <button type="button" className="doc-bar" key={day.day} aria-pressed={day.day === selected} aria-label={`${day.day}: ${day.count} transfers`} onClick={() => onSelect(day.day === selected ? null : day.day)} title={`${day.day} · ${day.count} transfers`}>
        <span style={{ opacity: selected && selected !== day.day ? 0.4 : 1, height: `${Math.max(4, Math.round(day.count / max * 100))}%` }} />
      </button>)}
    </div>
    <div className="doc-bars-axis" aria-hidden="true"><span>{days[0].day}</span><span>{days.at(-1).day}</span></div>
    <p className="doc-line">{days.length} active {days.length === 1 ? 'day' : 'days'} · peak {peak.count} {peak.count === 1 ? 'transfer' : 'transfers'} on {peak.day}.</p>
  </>;
}