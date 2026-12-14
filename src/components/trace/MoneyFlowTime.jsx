import { useEffect } from 'react';
import { Play, Pause } from 'lucide-react';
import { compactUsd } from '@/lib/money-flow';

const when = seconds => (seconds ? `${new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '—');

// Replay the flow: dragging the slider walks the transfers in the order they
// happened, and the play button runs it through.
export default function MoneyFlowTime({ times, cursor, onChange, playing, onPlay, movedUsd, totalUsd }) {
  const min = times?.min ?? 0;
  const max = times?.max ?? 0;
  const value = cursor ?? max;

  useEffect(() => {
    if (!playing || !max) return undefined;
    const step = Math.max(1, Math.round((max - min) / 120));
    const timer = setInterval(() => {
      const next = (value ?? min) + step;
      if (next >= max) { onChange(max); onPlay(false); return; }
      onChange(next);
    }, 90);
    return () => clearInterval(timer);
  }, [playing, value, min, max, onChange, onPlay]);

  if (!max) return null;
  return <div className="mf-time">
    <button type="button" className="st-btn-quiet" onClick={() => onPlay(!playing)} aria-label={playing ? 'Pause the replay' : 'Play the flow'}>
      {playing ? <Pause size={13} aria-hidden="true"/> : <Play size={13} aria-hidden="true"/>}
    </button>
    <div className="mf-time-body">
      <div className="mf-time-read">
        <span>{when(value)}</span>
        <span>{compactUsd(movedUsd)} of {compactUsd(totalUsd)} moved</span>
        {cursor != null && <button type="button" className="mf-link" onClick={() => { onPlay(false); onChange(null); }}>Show all</button>}
      </div>
      <input type="range" min={min} max={max} step={60} value={value}
        aria-label="Replay the flow over time"
        onChange={event => { onPlay(false); onChange(Number(event.target.value)); }}/>
    </div>
  </div>;
}