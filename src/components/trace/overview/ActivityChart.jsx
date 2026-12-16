// Activity over time, from the same entries the Timeline module prints. The
// columns are transfers, coloured by direction; the day you pick filters the
// modules that follow the calendar.
export default function ActivityChart({ days, active, onDay, onModule }) {
  const peak = days.reduce((best, day) => Math.max(best, day.inCount + day.outCount), 1);
  const first = days[0]?.day ?? '';
  const last = days[days.length - 1]?.day ?? '';
  return <section className="ov-panel ov-activity" aria-label="Activity timeline">
    <header>
      <h3>Activity</h3>
      <button type="button" onClick={() => onModule('timeline')}>Timeline</button>
    </header>
    <div className="ov-columns" role="group" aria-label="Transfers per day">
      {days.map(day => {
        const total = day.inCount + day.outCount;
        return <button key={day.day} type="button" data-active={active === day.day || undefined} title={`${day.day}: ${day.inCount} in, ${day.outCount} out`} onClick={() => onDay(day.day === active ? null : day.day)} aria-label={`${day.day}, ${total} transfers`}>
          <i data-dir="out" style={{ height: `${(day.outCount / peak) * 100}%` }}/>
          <i data-dir="in" style={{ height: `${(day.inCount / peak) * 100}%` }}/>
        </button>;
      })}
    </div>
    <div className="ov-axis mono"><span>{first}</span><span>{last}</span></div>
  </section>;
}