import { useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { activeWindow } from '@/lib/trace-window';

const BLANK = { from: '', to: '', startBefore: '' };

// Collapsible, optional: a normal trace is unchanged when every field stays blank.
export default function TraceWindow({ value, onChange, onFocus }) {
  const [open, setOpen] = useState(false);
  const set = key => e => onChange({ ...value, [key]: e.target.value });
  return <div className="trace-window">
    <button type="button" className="trace-window-toggle" aria-expanded={open} onFocus={onFocus} onClick={() => { onFocus?.(); setOpen(!open); }}>
      <CalendarRange size={15} aria-hidden="true"/> Time window / starting tx
      {activeWindow(value) && <span className="trace-window-on">active</span>}
    </button>
    {open && <div className="trace-window-panel">
      <div className="trace-window-dates">
        <label>From date (UTC)<input type="date" value={value.from} max={value.to || undefined} onChange={set('from')}/></label>
        <label>To date (UTC)<input type="date" value={value.to} min={value.from || undefined} onChange={set('to')}/></label>
      </div>
      <label>Start before tx signature<input type="text" value={value.startBefore} placeholder="Optional Solana transaction signature" spellCheck="false" autoComplete="off" onChange={set('startBefore')}/></label>
      <p>Leave blank for a normal trace. A “To date” skips newer history with cheap signature lookups instead of parsing it; a “From date” stops the trace once the window’s oldest transaction is reached. Both apply to the searched wallet.</p>
      {activeWindow(value) && <button type="button" className="st-btn-quiet" onClick={() => onChange(BLANK)}>Clear window</button>}
    </div>}
  </div>;
}