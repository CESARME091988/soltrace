import {useState} from 'react';
import {ChevronRight} from 'lucide-react';
import {events} from '@/components/report/data';
export default function Timeline() {
  const [active, set] = useState(0);
  function moveFocus(event) {
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const i = buttons.indexOf(event.target);
    if (i < 0) return;
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[Math.max(0, Math.min(next, buttons.length - 1))]?.focus();
  }
  return <section><small>01 / EVENT LOG</small><h2>Incident timeline</h2>
    <div className="event-strip" role="group" aria-label="Timeline on October 29, UTC" onKeyDown={moveFocus}>
      {events.map(([time, chain, title], i) => <button type="button" key={i} className={active === i ? 'chosen' : ''} aria-expanded={active === i} aria-controls={active === i ? 'event-details' : undefined} onClick={() => set(active === i ? -1 : i)}>
        <em>{time}{i < 3 ? ' UTC' : ''}</em><strong>{chain}</strong><span>{title} <ChevronRight size={13} aria-hidden="true"/></span>
      </button>)}
    </div>
    <div aria-live="polite">{active >= 0 && <p id="event-details" className="evidence">{events[active][3]}</p>}</div>
  </section>;
}