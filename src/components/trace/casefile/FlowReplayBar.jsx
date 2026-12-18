import { useState } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import FlowReplayMinute from '@/components/trace/casefile/FlowReplayMinute';
import { minuteOf } from '@/lib/case-flow-replay';
import { timeText } from '@/lib/trace-time';
import { usd } from '@/lib/case-flow-display';

export default function FlowReplayBar({ replay, index, cursor, playing, speed, onSpeed, onSeek, onEvent, onPlay, onFull, onEvidence, onCloseMinute, highlight }) {
  const [hover, setHover] = useState(null);
  const { buckets, stops, events } = replay;
  const selected = buckets.find(bucket => bucket.minute === highlight);
  const active = buckets.find(bucket => bucket.minute === hover) ?? selected;
  const max = Math.max(1, ...buckets.map(bucket => bucket.usd));
  const routes = [...new Set(buckets.flatMap(bucket => Object.keys(bucket.routes)))].sort();
  const at = stops[index];
  const previous = events.findLast(event => event.time < at);
  const next = events.find(event => event.time > at);
  return <section className="cf-flow-time cf-replay" aria-label="Money flow time scrubber">
    <header><div><h3>Value moved per minute</h3><small>Historical USD · UTC · inactive minutes skipped</small></div>
      <div className="cf-replay-controls">
        <button type="button" className="st-btn-quiet" onClick={onPlay} disabled={!buckets.length}>{playing ? <Pause size={14}/> : <Play size={14}/>} {playing ? 'Pause' : 'Play'}</button>
        <label><span className="sr-only">Playback speed</span><select value={speed} onChange={event => onSpeed(Number(event.target.value))}>{[1, 5, 20].map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
        <button type="button" className="st-btn-quiet" aria-label="Jump to previous event" title="Previous event" disabled={!previous} onClick={() => onEvent(previous)}><SkipBack size={15}/></button>
        <button type="button" className="st-btn-quiet" aria-label="Jump to next event" title="Next event" disabled={!next} onClick={() => onEvent(next)}><SkipForward size={15}/></button>
        {cursor != null && <button type="button" className="st-btn-quiet" onClick={onFull}>Full view</button>}
        {cursor != null && onEvidence && <button type="button" className="st-btn-quiet" onClick={onEvidence}>Timeline evidence</button>}
      </div>
    </header>
    {!buckets.length ? <p className="cf-empty">No dated events to replay.</p> : <>
      <div className="cf-replay-chart" onMouseLeave={() => setHover(null)}>
        <div className="cf-time-bars">{buckets.map(bucket => <button type="button" key={bucket.minute} style={{ flexGrow: bucket.count }} onFocus={() => setHover(bucket.minute)} onBlur={() => setHover(null)} onMouseEnter={() => setHover(bucket.minute)}
          onClick={() => { setHover(null); onSeek(bucket.index, bucket.minute); }} aria-pressed={minuteOf(at) === bucket.minute && index > 0}
          aria-label={`${timeText(bucket.minute, 'utc')}, ${usd(bucket.usd)} priced${bucket.events.length ? `, ${bucket.events.map(event => event.label).join(', ')}` : ''}`}>
          {Object.entries(bucket.routes).map(([route, value]) => <i key={route} data-route={routes.indexOf(route) % 5} style={{ height: `${100 * value / max}%` }}/>)}
          {bucket.events.length > 0 && <span className="cf-replay-marker" title={bucket.events.map(event => event.label).join(' · ')}>{bucket.events.length > 1 ? bucket.events.length : '◆'}</span>}
        </button>)}</div>
        {active && <FlowReplayMinute bucket={active} pinned={hover == null} onClose={onCloseMinute} onEvent={onEvent}/>}
      </div>
      <input className="cf-replay-range" type="range" aria-label="Replay the money flow over time" aria-valuetext={timeText(at, 'utc')} min={0} max={stops.length - 1} value={index} onChange={event => { setHover(null); onSeek(Number(event.target.value)); }}/>
      <div className="cf-time-axis"><span>{timeText(stops[1], 'utc')}</span><span>{timeText(stops.at(-1), 'utc')}</span></div>
    </>}
  </section>;
}