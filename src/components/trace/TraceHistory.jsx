import { zoneLabel } from '@/lib/trace-time';

// Bars come from the same transaction list the header counts, so the tallest bar
// is the peak day the summary reports and a quiet day stays a visible gap.
export default function TraceHistory({ days, selected, zone = 'utc', activeDays = 0, peak, onSelect }) {
  const max = Math.max(1, ...days.map(day => day.count));
  const busiest = peak ?? days.reduce((best, day) => (day.count > best.count ? day : best), days[0]);
  const middle = days[Math.floor((days.length - 1) / 2)] ?? days[0];
  return <>
    <p className="doc-line">Choose a bar to filter the report by {zoneLabel(zone)} day. <button type="button" className="underline" disabled={!selected} onClick={() => onSelect(null)}>Show all dates</button></p>
    <div className="doc-bars" role="group" aria-label={`Transactions per ${zoneLabel(zone)} day from ${days[0].day} to ${days.at(-1).day}, on a scale from 0 to ${max}. Peak ${busiest.count} transactions on ${busiest.day}.`}>
      {days.map(day => <button type="button" className="doc-bar" key={day.day} aria-pressed={day.day === selected} aria-label={`${day.day}: ${day.count} ${day.count === 1 ? 'transaction' : 'transactions'}`} onClick={() => onSelect(day.day === selected ? null : day.day)} title={`${day.day} · ${day.count} ${day.count === 1 ? 'transaction' : 'transactions'}`}>
        <span style={{ opacity: selected && selected !== day.day ? 0.4 : 1, height: `${Math.max(day.count ? 3 : 1, Math.round(day.count / max * 100))}%` }} />
      </button>)}
    </div>
    <div className="doc-bars-axis" aria-hidden="true"><span>{days[0].day}</span><span>{middle.day}</span><span>{days.at(-1).day}</span></div>
    <p className="doc-line doc-bars-scale">Transactions per {zoneLabel(zone)} day, on a scale from 0 to {max}.</p>
    <p className="doc-line">{activeDays} active {activeDays === 1 ? 'day' : 'days'} of {days.length} · peak {busiest.count} {busiest.count === 1 ? 'transaction' : 'transactions'} on {busiest.day}.</p>
  </>;
}