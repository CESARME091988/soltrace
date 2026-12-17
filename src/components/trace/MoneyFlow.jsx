import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Download, Maximize2 } from 'lucide-react';
import { toast } from 'sonner';
import { getMoneyFlow } from '@/lib/money-flow-api';
import { autoFloorIndex, buildFlowView, focusSets, pathFocus } from '@/lib/money-flow-view';
import { ROLE_LABEL, ROLE_TONE } from '@/lib/money-flow';
import { usd } from '@/lib/money-format';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import { exportSvgPng } from '@/lib/money-flow-png';
import MoneyFlowCanvas from '@/components/trace/MoneyFlowCanvas';
import MoneyFlowPanel from '@/components/trace/MoneyFlowPanel';
import MoneyFlowPaths from '@/components/trace/MoneyFlowPaths';
import MoneyFlowTime from '@/components/trace/MoneyFlowTime';
import '@/components/trace/money-flow.css';

const FLOORS = [0, 1000, 5000, 10000, 50000, 100000, 500000, 1000000, 5000000];
const ROLES = ['subject', 'source', 'intermediary', 'bridge', 'cex', 'final'];
const TOKENS = [['SOL', '#14e8b5'], ['USDC', '#38bdf8'], ['other', '#a78bfa']];

// Money flow: the value that moved, read left to right from who funded the
// subject to where it stopped. The network graph stays one toggle away.
export default function MoneyFlow({ investigationId, enabled, focusRequest, networkGraph, onTrace, onPinWallet, disabled, version, hideChurn = true }) {
  const fetchFlow = useServerFn(getMoneyFlow);
  const query = useQuery({
    queryKey: ['money-flow', investigationId, version ?? '', hideChurn ? 'no-churn' : 'churn'],
    queryFn: () => fetchFlow({ data: { investigationId, includeChurn: !hideChurn } }),
    enabled: !!investigationId && !!enabled,
    staleTime: 30000,
    retry: false,
  });
  const flow = query.data ?? null;
  const [view, setView] = useState('money');
  // null until the reader moves the slider: the floor is then picked so the
  // graph opens with at most twelve wallets on it.
  const [floorIndex, setFloorIndex] = useState(null);
  const [showPrograms, setShowPrograms] = useState(false);
  const [animate, setAnimate] = useState(true);
  const [vertical, setVertical] = useState(false);
  const [focusAddress, setFocusAddress] = useState(null);
  const [pathId, setPathId] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const svgRef = useRef(null);
  const hostRef = useRef(null);
  const autoIndex = useMemo(() => autoFloorIndex(flow, FLOORS), [flow]);
  const activeFloor = floorIndex ?? autoIndex;
  const minUsd = FLOORS[activeFloor];

  const visibleRef = useRef(null);

  // "Focus on graph" from a card, a band or a table row arrives here.
  useEffect(() => {
    if (!focusRequest?.address) return;
    // A wallet under the current value floor is shown by widening the floor
    // first, so focus always lands on a node that is on the canvas.
    if (visibleRef.current && !visibleRef.current.has(focusRequest.address)) setFloorIndex(0);
    setView('money');
    setPathId(null);
    setFocusAddress(focusRequest.address);
    setFitKey(key => key + 1);
    hostRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusRequest?.at, focusRequest?.address]);

  useEffect(() => {
    const onKey = event => {
      if (event.key !== 'Escape') return;
      setFocusAddress(null);
      setPathId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const apply = () => setVertical(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  const flowView = useMemo(() => buildFlowView(flow, { minUsd, showPrograms, vertical }), [flow, minUsd, showPrograms, vertical]);
  useEffect(() => {
    visibleRef.current = new Set((flowView?.nodes ?? []).map(node => node.id));
  }, [flowView]);
  const focus = useMemo(() => {
    if (pathId) return pathFocus(flowView, flow?.paths?.find(path => path.id === pathId));
    return focusSets(flowView, focusAddress);
  }, [flowView, flow, focusAddress, pathId]);
  const focused = flow?.nodes?.find(node => node.address === focusAddress) ?? null;
  const labels = useMemo(() => new Map((flow?.nodes ?? []).map(node => [node.id, node.label])), [flow]);
  const totalUsd = useMemo(() => (flowView?.edges ?? []).reduce((sum, edge) => sum + edge.usd, 0), [flowView]);
  // A path is shown only when it reaches the same floor the graph uses, so the
  // list and the drawing can never disagree about the minimum.
  // Filter first, then present the five biggest eligible paths. The engine ranks
  // the whole graph, so a path that was sixth overall can lead after a filter.
  const paths = useMemo(() => (flow?.paths ?? []).filter(path => path.usd >= minUsd).slice(0, 5), [flow, minUsd]);
  const largestUsd = useMemo(() => (flow?.edges ?? []).reduce((best, edge) => Math.max(best, edge.usd), 0), [flow]);
  const movedUsd = useMemo(() => (flowView?.edges ?? [])
    .filter(edge => cursor == null || !edge.first || edge.first <= cursor)
    .reduce((sum, edge) => sum + edge.usd, 0), [flowView, cursor]);

  // Replay steps through the moments that actually carry a transfer, so no step
  // of the walk lands on an empty stretch of time.
  const stops = useMemo(() => {
    const seen = new Set();
    for (const edge of flowView?.edges ?? []) if (edge.first) seen.add(edge.first);
    return [...seen].sort((a, b) => a - b);
  }, [flowView]);

  const changeCursor = useCallback(value => setCursor(value), []);
  const changePlay = useCallback(value => setPlaying(value), []);

  function selectWallet(address) {
    setPathId(null);
    setFocusAddress(current => (current === address ? null : address));
  }

  function pickPath(path) {
    setFocusAddress(null);
    setPathId(current => (current === path.id ? null : path.id));
  }

  async function download() {
    try {
      await exportSvgPng(svgRef.current, `soltrace-money-flow-${String(flow?.wallet ?? 'trace').slice(0, 6)}.png`);
      toast.success('Graph exported.');
    } catch {
      toast.error('The graph could not be exported.');
    }
  }

  return <section className="mf" ref={hostRef} aria-label="Money flow">
    <header className="mf-head">
      <h3>Money flow</h3>
      {networkGraph && <div className="mf-views" role="group" aria-label="Value moved graph">
        <button type="button" data-active={view === 'money'} onClick={() => setView('money')}>Money flow</button>
        <button type="button" data-active={view === 'network'} onClick={() => setView('network')}>Network view</button>
      </div>}
    </header>

    {view === 'network' ? <div className="mf-network">{networkGraph}</div> : <>
      <div className="mf-toolbar">
        <label className="mf-floor" title="Transfers below this value are not drawn: they are counted in the Other node of their column, and top paths below it are hidden. The starting value is picked so at most 12 wallets show.">
          <span>Min transfer value</span>
          <input type="range" min="0" max={FLOORS.length - 1} step="1" value={activeFloor}
            aria-label="Minimum transfer value shown" onChange={event => setFloorIndex(Number(event.target.value))}/>
          <b>{minUsd ? usd(minUsd) : 'All'}</b>
        </label>
        <button type="button" className="st-btn-quiet" aria-pressed={showPrograms} onClick={() => setShowPrograms(value => !value)}>Show programs</button>
        <button type="button" className="st-btn-quiet" aria-pressed={animate} onClick={() => setAnimate(value => !value)}>Particles</button>
        <button type="button" className="st-btn-quiet" onClick={() => { setFocusAddress(null); setPathId(null); setFitKey(key => key + 1); }}>
          <Maximize2 size={12} aria-hidden="true"/> Fit
        </button>
        <button type="button" className="st-btn-quiet" onClick={download} disabled={!flowView}>
          <Download size={12} aria-hidden="true"/> PNG
        </button>
      </div>

      {focus?.path?.length > 1 && <p className="mf-crumb">
        {focus.path.map((address, index) => <span key={`${address}:${index}`}>
          {index > 0 && <i aria-hidden="true">→</i>}
          <button type="button" onClick={() => address === flow?.wallet ? (setFocusAddress(null), setPathId(null)) : selectWallet(address)}>
            {index === 0 ? 'Subject' : labels.get(address) ?? address.slice(0, 4) + '…' + address.slice(-4)}
          </button>
        </span>)}
      </p>}

      <div className="mf-main">
        <div className="mf-graph">
          {query.isPending ? <p className="mf-hint">Building the flow…</p>
            : query.isError ? <p className="mf-hint">The money flow could not be loaded.</p>
              : !flowView ? <p className="mf-hint">No priced transfers to map yet.</p>
                : flowView.empty ? <div className="mf-hint" role="status">
                  <p>No transfer reaches {usd(minUsd)}. The largest transfer in this trace is {usd(largestUsd)}.</p>
                  <button type="button" className="st-btn-quiet" onClick={() => setFloorIndex(0)}>Reset filters</button>
                </div>
                : <MoneyFlowCanvas
                  key={`${fitKey}:${minUsd}:${showPrograms}:${vertical}`}
                  view={flowView}
                  focus={focus}
                  animate={animate}
                  cursor={cursor}
                  centerOn={focusAddress}
                  onSelect={selectWallet}
                  svgRef={svgRef}
                />}
        </div>
        <aside className="mf-rail">
          {focused && <MoneyFlowPanel investigationId={investigationId} node={focused}
            onClear={() => setFocusAddress(null)} onTrace={onTrace} onPin={onPinWallet} busy={disabled}/>}
          <MoneyFlowPaths paths={paths} onPick={pickPath} active={pathId} minUsd={minUsd}/>
        </aside>
      </div>

      {!flowView?.empty && <MoneyFlowTime stops={stops} cursor={cursor} onChange={changeCursor} playing={playing}
        onPlay={changePlay} movedUsd={movedUsd} totalUsd={totalUsd}/>}

      <footer className="mf-legend">
        <span className="mf-legend-group">
          {ROLES.map(role => <span key={role}><i style={{ background: role === 'final' ? '#1b0f16' : ROLE_TONE[role], borderColor: ROLE_TONE[role] }}/>{ROLE_LABEL[role]}</span>)}
        </span>
        <span className="mf-legend-group">
          {TOKENS.map(([label, tone]) => <span key={label}><i className="mf-line" style={{ background: tone }}/>{label}</span>)}
          <span><i className="mf-line" style={{ background: '#a78bfa' }}/>⇄ swap</span>
        </span>
        {flowView?.hidden?.wallets > 0 && <span className="mf-legend-note">
          {flowView.hidden.wallets} wallets under {usd(minUsd)} rolled into Other ({usd(flowView.hidden.usd)})
        </span>}
        <a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a>
      </footer>
    </>}
  </section>;
}