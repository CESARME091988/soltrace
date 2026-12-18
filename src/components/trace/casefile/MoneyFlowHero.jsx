import { useEffect, useMemo, useState } from 'react';
import useFlowPlaybackClock from '@/hooks/useFlowPlaybackClock';
import { buildReplay, minuteOf, replayFlow } from '@/lib/case-flow-replay';
import { usd } from '@/lib/case-flow-display';
import { timeText } from '@/lib/trace-time';
import FlowDiagram from '@/components/trace/casefile/FlowDiagram';
import FlowPricePreview from '@/components/trace/casefile/FlowPricePreview';
import FlowReplayBar from '@/components/trace/casefile/FlowReplayBar';
import '@/components/trace/casefile/flow-replay.css';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import '@/components/trace/casefile/priced-flow.css';

const percent = (part, total) => (100 * part / total).toLocaleString('en-US', { maximumFractionDigits: 1 });

export default function MoneyFlowHero({ model, onNode, pending, solPrice, replayTime, onReplayTime, events, onTimelineEvidence }) {
  const [peek, setPeek] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => { if (model.pricedFlow) setAnimate(true); }, [model.pricedFlow]);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [highlight, setHighlight] = useState(null);
  const [hasReplayed, setHasReplayed] = useState(false);
  const replay = useMemo(() => buildReplay(model, events), [model, events]);
  const last = replay.stops.length - 1;
  const index = replayTime == null ? last : Math.max(0, replay.stops.findLastIndex(time => time <= replayTime));
  const frame = useMemo(() => replayFlow(model, replayTime, highlight), [model, replayTime, highlight]);
  const totals = frame.nodes.find(node => node.id === 'subject');
  const exits = replay.exits.filter(event => replayTime == null || (event.time > 0 && event.time <= replayTime)).length;
  const advance = next => onReplayTime(replay.stops[next]);
  useFlowPlaybackClock({ playing, speed, index, last, onIndex: advance, onPlay: setPlaying,
    baseMs: Math.max(160, Math.min(760, 32000 / Math.max(1, last))), minMs: 16 });
  const seek = (next, minute = null) => { setPlaying(false); setPeek(null); setHighlight(minute); advance(next); };
  const play = restart => {
    if (last < 1) return;
    setHasReplayed(true); setHighlight(null); setPeek(null);
    if (restart || !playing) { if (restart || index >= last) advance(0); setPlaying(true); }
    else setPlaying(false);
  };
  const eventSeek = event => seek(replay.stops.indexOf(event.time), minuteOf(event.time));
  const { total, covered, gecko, stale } = model.coverage;
  const open = node => { setPlaying(false); setPeek(null); setSheet(null); onNode(node); };
  function preview(link, event) {
    const box = event.currentTarget.getBoundingClientRect();
    setPeek({ link, point: { x: Math.max(12, Math.min(window.innerWidth - 344, box.right + 10)), y: Math.max(12, Math.min(window.innerHeight - 395, box.top)) } });
  }
  return <section className="cf-hero cf-priced-hero" aria-labelledby="cf-hero-title" aria-busy={pending || undefined}>
    <header className="cf-priced-head"><div><span className="cf-eyebrow">Historical USD at movement</span><h2 id="cf-hero-title">Follow the money</h2></div>
      <div className="cf-pricing-badges">
        <a className="cf-gecko-badge" href={PRICE_ATTRIBUTION.url} target="_blank" rel="noreferrer"><img src="https://framerusercontent.com/images/ZEEKZ6Q7KpIrkIzeeREeoZ5sXss.svg" alt="" width="68" height="15" draggable={false}/>{gecko > 0 ? 'Historical prices by CoinGecko' : 'CoinGecko historical pricing'}</a>
        <span>{pending ? 'Loading historical prices…' : total && covered ? `${percent(covered, total)}% of transfers priced at block time${stale ? ' · saved pricing' : ''}` : 'Historical prices not available yet'}</span>
        {covered > gecko && gecko > 0 && <small>{percent(gecko, total)}% using CoinGecko · other sources identified per leg</small>}
        <details className="cf-pricing-method"><summary>How pricing works</summary><p>Each leg is valued at its own block time using the available historical price point. CoinGecko market history and pool candles are used where available; a fallback source is named on the leg. The published point can differ from the block time. Unpriced legs are not counted as zero, and today’s quote is only a comparison.</p></details>
      </div>
    </header>
    <div className="cf-replay-counter"><time>{last >= 0 ? timeText(replay.stops[index], 'utc') : 'Time unavailable'}</time>
      <span>Value moved so far: <b>{covered ? usd(totals?.value ?? 0) : 'Unpriced'}</b><small> · priced direct legs, excluding churn</small></span>
      <span>Exits so far: <b>{exits} of {replay.exits.length}</b></span>
      {!hasReplayed && last > 0 && <button type="button" className="action" onClick={() => play(true)}>Replay the money</button>}
    </div>
    <FlowDiagram model={frame} animate={animate} onNode={open} onLink={(link, event, mobile) => { if (mobile || event.pointerType === 'touch') { setPlaying(false); setPeek(null); setSheet(link); } else open(link); }} onPeek={preview} onLeave={() => setPeek(null)}/>
    <div className="cf-hero-legend"><span><i aria-hidden="true"/>Traced</span><span><i className="dashed" aria-hidden="true"/>Unresolved</span><span><i className="churn" aria-hidden="true"/>Pass-through churn, excluded</span><span>{model.pricedFlow ? 'Thickness shows historical USD' : 'No historical USD thickness yet'}</span></div>
    <FlowReplayBar replay={replay} index={index} cursor={replayTime} playing={playing} speed={speed} onSpeed={setSpeed}
      onSeek={seek} onEvent={eventSeek} onPlay={() => play(false)} onFull={() => { setPlaying(false); setHighlight(null); onReplayTime(null); }}
      highlight={highlight} onCloseMinute={() => setHighlight(null)} onEvidence={onTimelineEvidence ? () => { setPlaying(false); onTimelineEvidence(); } : undefined}/>
    {peek && !sheet && !playing && <FlowPricePreview link={peek.link} point={peek.point} solPrice={solPrice}/>}
    {sheet && <FlowPricePreview key={sheet.id} link={sheet} solPrice={solPrice} onClose={() => setSheet(null)} onEvidence={() => open(sheet)}/>}
  </section>;
}