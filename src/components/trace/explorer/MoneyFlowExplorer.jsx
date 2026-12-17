import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { getMoneyFlow } from '@/lib/money-flow-api';
import { buildExplorerModel, churnIntent, fitCamera, initialFilters, playbackAt, screenToWorld, withBasis } from '@/lib/money-flow-explorer';
import { compactUsd, countText } from '@/lib/money-figure';
import { exportSvgPng } from '@/lib/money-flow-png';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import { shortAddress } from '@/lib/value-moved-analytics';
import FlowCanvas from '@/components/trace/explorer/FlowCanvas';
import FlowToolbar, { filterChips } from '@/components/trace/explorer/FlowToolbar';
import FlowPlayback from '@/components/trace/explorer/FlowPlayback';
import FlowEvidence from '@/components/trace/explorer/FlowEvidence';
import '@/components/trace/explorer/explorer.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// One legend for the footer and for the exported image.
const LEGEND = [
  { label: 'Inbound', color: '#14e8b5' },
  { label: 'Outbound', color: '#f05268' },
  { label: 'Bidirectional', color: '#38bdf8' },
  { label: 'Bridge', color: '#9945ff' },
  { label: 'Recognized entity', color: '#f5b942' },
  { label: 'Unpriced', color: '#64748b' },
];

// The Money Flow Explorer: the reconciled population, filtered, aggregated,
// ranked, drawn and replayed from one model. Nothing here fetches blockchain
// data, requests a price or writes an investigation.
export default function MoneyFlowExplorer({
  investigationId, enabled, focusRequest, onTrace, onPinWallet, disabled, version, hideChurn = true,
  onChurnChange, onSelectAddress, basisLabel = '', providedFlow = null,
}) {
  const fetchFlow = useServerFn(getMoneyFlow);
  const query = useQuery({
    queryKey: ['money-flow', investigationId, version ?? '', hideChurn ? 'no-churn' : 'churn'],
    queryFn: () => fetchFlow({ data: { investigationId, includeChurn: !hideChurn } }),
    enabled: !!investigationId && !!enabled && !providedFlow,
    staleTime: 30000,
    retry: false,
  });
  // The Money Flow module fetches one population and hands it here, so the
  // dashboard and the map read the same snapshot instead of two.
  const flow = providedFlow ?? query.data ?? null;
  const loading = !providedFlow && query.isPending;

  const [view, setView] = useState('flow');
  const [filters, setFilters] = useState(() => initialFilters({ includeChurn: !hideChurn }));
  const [density, setDensity] = useState('smart');
  const [metric, setMetric] = useState('usd');
  const [selection, setSelection] = useState(null);
  const [promoted, setPromoted] = useState([]);
  const [particles, setParticles] = useState(true);
  const [labels, setLabels] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [camera, setCamera] = useState({ k: 1, x: 0, y: 0 });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [index, setIndex] = useState(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  // Motion is a preference, not a decoration: reduced motion disables the
  // particles and leaves the map fully readable.
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const svgRef = useRef(null);
  const pointers = useRef(new Map());
  const pan = useRef(null);

  // The container is measured, never assumed: the layout is computed from the
  // space the map actually has.
  useEffect(() => {
    const element = stageRef.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(entries => {
      const box = entries[0]?.contentRect;
      if (box) setSize({ width: Math.round(box.width), height: Math.round(box.height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The map's round-trip filter is reported up from the reader's own change (see
  // applyFilters), never from the filter state itself: an effect watching the
  // state re-reported the module's basis back to it on the render before the
  // basis had been applied here, and the two settings drove each other in a loop.

  // The module owns the movement basis. When it changes, the map adopts it and
  // keeps the reader's own filters, so the basis label can never disagree with
  // the population the chart is actually drawing.
  useEffect(() => { setFilters(current => withBasis(current, !hideChurn)); }, [hideChurn]);

  const usdAvailable = useMemo(() => (flow?.legs ?? []).some(leg => leg.priced), [flow]);
  useEffect(() => {
    if (usdAvailable) return;
    setMetric('transfers');
    setFilters(current => ({ ...current, minIndividual: 0, minRelationship: 0, price: ['exact', 'nearest', 'unpriced'] }));
  }, [usdAvailable]);

  const labels_ = useMemo(() => new Map((flow?.nodes ?? []).map(node => [node.id, node.label])), [flow]);
  const assets = useMemo(() => {
    const byMint = new Map();
    for (const leg of flow?.legs ?? []) if (leg.mint) byMint.set(leg.mint, leg.symbol || shortAddress(leg.mint));
    return [...byMint.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [flow]);

  const model = useMemo(() => {
    if (!flow?.legs?.length) return null;
    return buildExplorerModel({
      legs: flow.legs, wallet: flow.wallet, labels: labels_, filters,
      density, metric, width: size.width || 900, height: size.height || 460, asset: filters.asset,
      promote: promoted, basisLabel,
    });
  }, [flow, labels_, filters, density, metric, size.width, size.height, promoted, basisLabel]);

  const redraw = model;

  const stops = model?.stops ?? [];
  const cursor = index == null ? null : stops[Math.min(index, Math.max(0, stops.length - 1))] ?? null;
  const playback = useMemo(
    () => (redraw && cursor != null ? playbackAt(redraw.edges, cursor, { wallet: redraw.wallet }) : null),
    [redraw, cursor],
  );

  // Playback walks the moments that carry a transfer, at the chosen rate.
  useEffect(() => {
    if (!playing || !stops.length) return undefined;
    const step = Math.max(45, Math.round(760 / speed));
    const timer = setInterval(() => {
      setIndex(current => {
        const at = current == null ? 0 : current;
        if (at >= stops.length - 1) { setPlaying(false); return stops.length - 1; }
        return at + 1;
      });
    }, step);
    return () => clearInterval(timer);
  }, [playing, speed, stops.length]);

  const fit = useCallback(() => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!redraw || !box) { setCamera({ k: 1, x: 0, y: 0 }); return; }
    setCamera(fitCamera({ width: redraw.view.width, height: redraw.view.height }, { width: box.width, height: box.height }));
  }, [redraw]);

  useEffect(() => { fit(); }, [size.width, size.height, redraw?.view.width, redraw?.view.height]);

  // Centre one wallet: the same camera the wheel and pinch move, so drawing and
  // hit testing keep one coordinate system.
  const focusNode = node => {
    if (!node || !redraw) return;
    const k = Math.max(camera.k, 1.4);
    setCamera({ k, x: redraw.view.width / 2 - node.x * k, y: redraw.view.height / 2 - node.y * k });
  };

  useEffect(() => {
    const onFull = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => document.removeEventListener('fullscreenchange', onFull);
  }, []);

  useEffect(() => {
    const onKey = event => {
      if (event.key !== 'Escape') return;
      if (document.fullscreenElement) return;
      setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // "Focus on graph" from a card or a table row arrives here.
  useEffect(() => {
    if (!focusRequest?.address) return;
    setView('flow');
    setSelection({ kind: 'node', id: focusRequest.address });
    setFilters(current => ({ ...current, search: '' }));
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusRequest?.at, focusRequest?.address]);

  const layoutPoint = event => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || !redraw) return { x: 0, y: 0 };
    return screenToWorld(camera, { x: event.clientX, y: event.clientY }, {
      left: box.left, top: box.top, width: box.width, height: box.height,
      viewWidth: redraw.view.width, viewHeight: redraw.view.height,
    });
  };

  const zoomAt = (factor, point) => setCamera(current => {
    const k = clamp(current.k * factor, 0.4, 4);
    return {
      k,
      x: point.x - ((point.x - current.x) * k) / current.k,
      y: point.y - ((point.y - current.y) * k) / current.k,
    };
  });

  const onWheel = event => {
    if (!redraw) return;
    const point = layoutPoint(event);
    zoomAt(event.deltaY < 0 ? 1.12 : 0.89, point);
  };

  const onPanStart = event => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) pan.current = { x: event.clientX, y: event.clientY, camera };
  };

  const onPanMove = event => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || !redraw) return;
    const scale = redraw.view.width / box.width;
    if (pointers.current.size >= 2) {
      // Pinch: the distance between two pointers is the zoom, their midpoint the
      // anchor, so the map follows the fingers.
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const previous = pan.current?.distance;
      pan.current = { distance, camera };
      if (previous) {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        zoomAt(distance / previous, layoutPoint({ clientX: mid.x, clientY: mid.y }));
      }
      return;
    }
    if (!pan.current) return;
    const dx = (event.clientX - pan.current.x) * scale;
    const dy = (event.clientY - pan.current.y) * scale;
    setCamera(current => ({ ...current, x: pan.current.camera.x + dx, y: pan.current.camera.y + dy }));
  };

  const onPanEnd = event => {
    pointers.current.delete(event.pointerId);
    if (!pointers.current.size) pan.current = null;
  };

  const select = next => {
    setSelection(next ?? null);
    if (next?.kind === 'group') setPromoted([]);
    // The module offers "Open in Network" for whatever the reader has selected;
    // a group is not an address, so it offers none.
    onSelectAddress?.(next?.kind === 'node' ? next.id : null);
  };

  // One direction only: a change the reader makes in the toolbar is reported up,
  // while the module's basis arrives as a prop and is applied by the effect above.
  const applyFilters = next => {
    const intent = churnIntent(filters, next);
    if (intent != null) onChurnChange?.(intent);
    setFilters(next);
  };

  const resetFilters = () => {
    setFilters(initialFilters({ includeChurn: !hideChurn }));
    setPromoted([]);
    setSelection(null);
    setIndex(null);
    setPlaying(false);
  };

  // Two exports, one snapshot: the complete filtered flow, or the frame the
  // reader is currently looking at. Both state the same population, scope and
  // pricing basis the map was drawn with.
  const exportPng = async ({ frame = false } = {}) => {
    if (!redraw) return;
    const restore = camera;
    if (!frame) setCamera({ k: 1, x: 0, y: 0 });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const applied = filterChips(filters, !!filters.programs).map(([label]) => label);
    const drawn = redraw.view.population ?? {};
    const meta = {
      title: flow?.name || 'Money flow',
      subject: redraw.wallet,
      brandNote: frame && cursor
        ? `Playback frame · ${new Date(cursor * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`
        : 'Blockchain investigation workspace',
      population: [
        `${countText(model.summary.legs)} of ${countText(model.allLegs.length)} reconciled legs`,
        `${countText(model.summary.direct)} direct counterparties`,
        ...(model.summary.context > 0 ? [`${countText(model.summary.context)} transaction-context wallets`] : []),
        `drawn: subject + ${countText(drawn.shown ?? 0)} named wallets + ${countText(drawn.otherNodes ?? 0)} Other groups (${countText(drawn.grouped ?? 0)} wallets)`,
        `${compactUsd(model.summary.usd)} historical value`,
        ...(model.summary.unpricedLegs > 0 ? [`${countText(model.summary.unpricedLegs)} unpriced legs`] : []),
        ...(drawn.internalLegs > 0 ? [`${countText(drawn.internalLegs)} internal group movements`] : []),
        ...(applied.length ? [`filters: ${applied.join(', ')}`] : []),
      ].join(' · '),
      legend: [
        ...LEGEND,
        { label: 'Dashed is an association without a price point', color: '#64748b', kind: 'line' },
        { label: 'Ribbon width follows the square root of the amount', color: '#64748b', kind: 'line' },
      ],
      note: `${PRICE_ATTRIBUTION.label}. Values are historical USD at the time each transfer moved; unpriced legs carry no dollar value. The map draws only the transfers this investigation retrieved.`,
    };
    try {
      await exportSvgPng(svgRef.current, `soltrace-money-flow-${String(redraw.wallet).slice(0, 6)}${frame ? '-frame' : ''}.png`, meta);
      toast.success(frame ? 'Playback frame exported.' : 'Money flow exported.');
    } catch {
      toast.error('The money flow could not be exported.');
    } finally {
      setCamera(restore);
    }
  };

  const selectedNode = selection?.kind === 'node' ? model?.nodes.find(node => node.id === selection.id) ?? null : null;
  const selectedEdge = selection?.kind === 'edge' ? model?.edges.find(edge => edge.id === selection.id) ?? null : null;
  const range = { from: model?.summary.from ?? 0, to: model?.summary.to ?? 0 };

  return <section className="mfx" ref={rootRef} aria-label="Money flow explorer">
    <div className="mfx-shell">
      <FlowToolbar
        view={view} onView={setView} networkAvailable={false}
        density={density} onDensity={setDensity} metric={metric} onMetric={setMetric}
        filters={filters} onFilters={applyFilters} onReset={resetFilters}
        showPrograms={!!filters.programs} onPrograms={next => setFilters(current => ({ ...current, programs: next }))}
        particles={particles} onParticles={setParticles}
        labels={labels} onLabels={setLabels}
        onFit={fit}
        onZoomIn={() => zoomAt(1.25, { x: (redraw?.view.width ?? 0) / 2, y: (redraw?.view.height ?? 0) / 2 })}
        onZoomOut={() => zoomAt(0.8, { x: (redraw?.view.width ?? 0) / 2, y: (redraw?.view.height ?? 0) / 2 })}
        onResetView={() => setCamera({ k: 1, x: 0, y: 0 })}
        onFullscreen={() => {
          if (document.fullscreenElement) document.exitFullscreen();
          else rootRef.current?.requestFullscreen?.().catch(() => setFullscreen(false));
        }}
        fullscreen={fullscreen}
        onPng={() => exportPng({ frame: false })} onPngFrame={() => exportPng({ frame: true })}
        canExport={!!redraw}
        assets={assets} disabled={disabled || !usdAvailable}
        analysis={model?.pathAnalysis}
      />

      {loading ? <p className="mfx-hint">Building the flow…</p>
        : query.isError ? <p className="mfx-hint">The money flow could not be loaded.</p>
          : !flow?.legs?.length ? <div className="mfx-hint" role="status">
            <p>No transfer legs are stored for this investigation yet.</p>
          </div>
            : !redraw ? <p className="mfx-hint">Nothing to map.</p>
                : <>
                  <div role="group" aria-label="Flow scope" style={{ display: 'flex', gap: 4, padding: '0 2px 6px' }}>
                    {[['direct', 'Direct flow'], ['context', 'Expanded context']].map(([id, label]) => <button key={id} type="button"
                      onClick={() => setFilters(current => ({ ...current, scope: id }))}
                      style={{
                        border: `1px solid ${model.scope === id ? '#14e8b5' : '#263449'}`,
                        borderRadius: 6, padding: '6px 10px', cursor: 'pointer',
                        font: '500 11px/1 "Inter", Arial, sans-serif',
                        background: model.scope === id ? '#14e8b5' : '#0b1120',
                        color: model.scope === id ? '#080b14' : '#94a3b8',
                      }}>{label}</button>)}
                  </div>

                  <div className="mfx-population" role="status" aria-live="polite">
                    <b>{countText(model.summary.legs)}</b> legs · {countText(model.summary.directWallets)} direct wallets
                    {model.summary.contextWallets > 0 && <> · {countText(model.summary.contextWallets)} context wallets</>}
                    {model.summary.selfTransfers > 0 && <> · {countText(model.summary.selfTransfers)} self-transfers excluded</>}
                    {' · '}drawn: {countText(redraw.view.population.visibleWallets)} wallets
                    {redraw.view.population.groupedWallets > 0 && ` + ${countText(redraw.view.population.groupedWallets)} grouped`}
                    {redraw.view.population.bidirectionalInstances > 0 && ` · ${countText(redraw.view.population.bidirectionalInstances)} two-sided instances`}
                    {' · '}{compactUsd(model.summary.usd)} visible historical value
                    {model.summary.unpricedLegs > 0 && <> · {countText(model.summary.unpricedLegs)} unpriced</>}
                    {(redraw.view.represented?.internalLegs ?? 0) > 0 && <> · {countText(redraw.view.represented.internalLegs)} internal</>}
                    {model.scope === 'direct' && model.contextHidden > 0 && <> · {countText(model.contextHidden)} context legs hidden</>}
                    {range.from > 0 && <> · {new Date(range.from * 1000).toISOString().slice(0, 10)} → {new Date(range.to * 1000).toISOString().slice(0, 10)}</>}
                  </div>

                  {!usdAvailable && <p className="mfx-note">
                    No historical pricing is stored yet, so the map shows observed transfer counts, direction and
                    relationships. Dollar filters and value-based sizing are disabled. Price transfers to add values.
                  </p>}

                  {model.summary.legs === 0 ? <div className="mfx-empty" role="status">
                    <p><b>No transfer meets the active criteria.</b></p>
                    <ul>
                      <li>{countText(model.summary.filteredOut)} legs excluded ({compactUsd(model.summary.filteredOutUsd)} priced)</li>
                      {Object.entries(model.excluded.reasons).map(([reason, count]) => <li key={reason}>{reason}: {countText(count)}</li>)}
                    </ul>
                    <button type="button" className="mfx-tbtn mfx-tbtn-wide" onClick={resetFilters}>Reset filters</button>
                  </div> : <>
                    <div className="mfx-stage" ref={stageRef}>
                      <FlowCanvas
                        model={redraw} playback={playback} selection={selection} onSelect={select}
                        camera={camera} onWheel={onWheel}
                        onPanStart={onPanStart} onPanMove={onPanMove} onPanEnd={onPanEnd}
                        particles={particles && !reducedMotion}
                        showLabels={labels}
                        title={flow?.name || 'Money flow'}
                        subject={redraw.wallet}
                        svgRef={svgRef}
                        dimmed={false}
                      />
                      {(selectedNode || selectedEdge) && <div className="mfx-inspect" role="group" aria-label="Selection">
                        <div>
                          {selectedNode && <p>
                            <b>{selectedNode.id === redraw.wallet ? 'Subject wallet' : selectedNode.label || shortAddress(selectedNode.id)}</b>
                            <code>{selectedNode.id}</code>
                            <span>{selectedNode.totalUsd ? compactUsd(selectedNode.totalUsd) : selectedNode.unpriced ? 'unpriced' : compactUsd(0)} · {countText(selectedNode.count)} transfers{selectedNode.unpriced ? ` · ${countText(selectedNode.unpriced)} unpriced` : ''}</span>
                          </p>}
                          {selectedEdge && <p>
                            <b>{shortAddress(selectedEdge.source)} → {shortAddress(selectedEdge.target)}</b>
                            <span>{selectedEdge.usd ? compactUsd(selectedEdge.usd) : 'unpriced'} · {countText(selectedEdge.count)} transfers · {countText(selectedEdge.transactions.size)} transactions</span>
                            <span className="mfx-ids">{selectedEdge.events.slice(0, 3).map(event => event.signature.slice(0, 10)).join(' · ')}{selectedEdge.events.length > 3 ? ' …' : ''}</span>
                          </p>}
                        </div>
                        <div className="mfx-inspect-actions">
                          {selectedNode && <button type="button" onClick={() => focusNode(selectedNode)}>Focus</button>}
                          {selectedNode && selectedNode.id !== redraw.wallet && <>
                            <button type="button" disabled={disabled} onClick={() => onTrace?.(selectedNode.id)}>Trace</button>
                            <button type="button" disabled={disabled} onClick={() => onPinWallet?.({ address: selectedNode.id })}>Pin</button>
                          </>}
                          <button type="button" onClick={() => setSelection(null)}>Clear</button>
                        </div>
                      </div>}
                    </div>

                    {stops.length > 0 && <FlowPlayback
                      stops={stops} index={index ?? stops.length - 1} cursor={cursor}
                      onCursor={next => { setIndex(next); }}
                      playing={playing} onPlay={setPlaying} speed={speed} onSpeed={setSpeed}
                      usd={playback ? playback.usd : model.summary.usd}
                      total={model.summary.legs}
                      events={playback ? playback.count : model.summary.legs}
                      untimed={model.untimed}
                      range={range}
                    />}

                    <footer className="mfx-legend">
                      {LEGEND.map(item => <span key={item.label}><i style={{ background: item.color }} />{item.label}</span>)}
                      {/* The pricing attribution is stated once, by the module that
                          holds this map; it is not repeated beside the legend. */}
                      <span className="mfx-legend-note">Solid is observed transfer; dashed is an association without a price point.</span>
                    </footer>

                    <FlowEvidence
                      model={{ ...redraw, plan: model.plan }} selection={selection} onSelect={select}
                      onPromote={address => setPromoted(current => [...new Set([...current, address])])}
                      onTrace={onTrace} onPinWallet={onPinWallet} disabled={disabled}
                    />
                  </>}
                </>}
    </div>
  </section>;
}