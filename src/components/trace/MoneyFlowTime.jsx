import { useEffect, useRef } from 'react';
import { Play, Pause } from 'lucide-react';
import { compactUsd } from '@/lib/money-flow';

const when = seconds => (seconds ? `${new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '—');

// Replay the flow: the slider walks only the moments that carry a transfer, so
// every step shows money moving instead of holding on an empty stretch of time.
export default function MoneyFlowTime({ stops, cursor, onChange, playing, onPlay, movedUsd, totalUsd }) {
  const last = Math.max(0, (stops?.length ?? 0) - 1);
  const at = cursor == null || !stops?.length
    ? last
    : Math.max(0, stops.reduce((best, time, index) => (time <= cursor ? index : best), 0));
  const value = stops?.[at] ?? 0;
  const position = useRef(at);

  useEffect(() => { position.current = at; }, [at]);

  useEffect(() => {
    if (!playing || last < 1) return undefined;
    // Spread the whole run over a few seconds whatever the number of buckets.
    const jump = Math.max(1, Math.ceil((last + 1) / 70));
    const timer = setInterval(() => {
      const next = Math.min(last, position.current + jump);
      position.current = next;
      onChange(stops[next]);
      if (next >= last) onPlay(false);
    }, 110);
    return () => clearInterval(timer);
  }, [playing, last, stops, onChange, onPlay]);

  if (!last) return null;
  return <div className="mf-time">
    <button type="button" className="st-btn-quiet" onClick={() => onPlay(!playing)} aria-label={playing ? 'Pause the replay' : 'Play the flow'}>
      {playing ? <Pause size={13} aria-hidden="true"/> : <Play size={13} aria-hidden="true"/>}
    </button>
    <div className="mf-time-body">
      <div className="mf-time-read">
        <span>{when(value)}</span>
        <span>{compactUsd(movedUsd)} of {compactUsd(totalUsd)} moved</span>
        <span>{at + 1} / {last + 1}</span>
        {cursor != null && <button type="button" className="mf-link" onClick={() => { onPlay(false); onChange(null); }}>Show all</button>}
      </div>
      <input type="range" min={0} max={last} step={1} value={at}
        aria-label="Replay the flow over time"
        onChange={event => { onPlay(false); onChange(stops[Number(event.target.value)]); }}/>
    </div>
  </div>;
}