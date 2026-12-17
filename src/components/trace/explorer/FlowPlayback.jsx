import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { countText } from '@/lib/money-figure';
import { compactUsd } from '@/lib/money-figure';

const SPEEDS = [0.5, 1, 2, 5, 10];

const utc = seconds => (seconds
  ? `${new Date(seconds * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC`
  : '—');

const gap = (from, to) => {
  if (!from || !to || to <= from) return 'a single moment';
  const total = to - from;
  if (total >= 86400) return `${Math.round(total / 86400)} days`;
  if (total >= 3600) return `${Math.round(total / 3600)} hours`;
  return `${Math.max(1, Math.round(total / 60))} min`;
};

// Reconstruction, not animation of a total: each step lands on a moment that
// carries a transfer, and the value shown is the value that had moved by then.
export default function FlowPlayback({
  stops, index, cursor, onCursor, playing, onPlay, speed, onSpeed, usd, total, events, untimed, range,
}) {
  const last = Math.max(0, (stops?.length ?? 0) - 1);
  const at = index ?? last;
  const compressed = stops?.length > 1 && stops[last] - stops[0] > 86400 * 2;

  return <section className="mfx-playback" aria-label="Playback timeline">
    <div className="mfx-transport">
      <button type="button" className="mfx-tbtn" onClick={() => { onPlay(false); onCursor(0); }} aria-label="Restart playback" title="Restart">
        <RotateCcw size={13} aria-hidden="true" />
      </button>
      <button type="button" className="mfx-tbtn" onClick={() => onCursor(Math.max(0, at - 1))} aria-label="Previous transfer" title="Previous transfer">
        <SkipBack size={13} aria-hidden="true" />
      </button>
      <button type="button" className="mfx-tbtn mfx-tbtn-play" onClick={() => onPlay(!playing)}
        aria-pressed={playing} aria-label={playing ? 'Pause playback' : 'Play playback'} title={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
      </button>
      <button type="button" className="mfx-tbtn" onClick={() => onCursor(Math.min(last, at + 1))} aria-label="Next transfer" title="Next transfer">
        <SkipForward size={13} aria-hidden="true" />
      </button>
      <label className="mfx-speed">
        <span className="sr-only">Playback speed</span>
        <select value={speed} onChange={event => onSpeed(Number(event.target.value))} aria-label="Playback speed">
          {SPEEDS.map(rate => <option key={rate} value={rate}>{rate}×</option>)}
        </select>
      </label>
    </div>

    <div className="mfx-scrub">
      <input
        type="range" min="0" max={last} step="1" value={at}
        aria-label="Playback position" aria-valuetext={utc(stops?.[at])}
        onChange={event => { onPlay(false); onCursor(Number(event.target.value)); }}
      />
      <div className="mfx-scrub-meta">
        <b>{utc(stops?.[at])}</b>
        <span>{countText(Math.min(at + 1, stops?.length ?? 0))} of {countText(stops?.length ?? 0)} moments</span>
      </div>
    </div>

    <div className="mfx-playfigures">
      <span><b>{compactUsd(usd)}</b> visible at this moment</span>
      <span className="mfx-muted">{countText(events ?? 0)} of {countText(total ?? 0)} transfers</span>
      {untimed > 0 && <span className="mfx-warn">{countText(untimed)} untimed, shown only in the full view</span>}
      {compressed && <span className="mfx-muted">Time compressed across {gap(range?.from, range?.to)}</span>}
    </div>
  </section>;
}