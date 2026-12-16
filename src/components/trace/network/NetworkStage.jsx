import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NetworkCanvas from '@/components/trace/network/NetworkCanvas';
import NetworkLegend from '@/components/trace/network/NetworkLegend';
import NetworkEvidenceList from '@/components/trace/network/NetworkEvidenceList';
import NetworkTraceGuide from '@/components/trace/network/NetworkTraceGuide';
import { aggregateNodes, sizedNodes } from '@/lib/network-graph';
import { fitCamera, layoutNetwork, pointInView } from '@/lib/network-layout';
import '@/components/trace/network/network.css';

// The interactive network.
//
// The graph it is given is the adapter's own output: address-keyed nodes, counts
// that are array lengths, and one edge per observed direction. Above the display
// limit the remainder is grouped and disclosed, never dropped, and the accessible
// list holds every retrieved address including the grouped ones.

const SIZE_METRICS = [
  ['transfers', 'Transfers'],
  ['transactions', 'Transactions'],
  ['value', 'USD value'],
];

export default function NetworkStage({ graph, running = false, selected: controlled = null, onSelect }) {
  const wrap = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [sizeBy, setSizeBy] = useState('transfers');
  const [own, setOwn] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [replay, setReplay] = useState(0);
  const selected = controlled ?? own;

  useEffect(() => {
    const element = wrap.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(entries => {
      const box = entries[0].contentRect;
      setSize({ width: Math.max(1, Math.round(box.width)), height: Math.max(1, Math.round(box.height)) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A narrow stage shows fewer nodes individually; the rest are grouped and the
  // count is printed, so nothing disappears without a word.
  const limit = size.width && size.width < 720 ? 48 : 120;
  const sized = useMemo(() => sizedNodes(graph?.nodes ?? [], sizeBy), [graph, sizeBy]);
  const view = useMemo(() => aggregateNodes(sized, { limit }), [sized, limit]);
  const layout = useMemo(() => layoutNetwork({
    nodes: view.shown,
    clusters: view.clusters,
    width: size.width || 900,
    height: size.height || 600,
  }), [view, size]);
  const fit = useMemo(() => fitCamera(layout, { width: size.width || 900, height: size.height || 600 }), [layout, size]);
  const camera = useMemo(() => ({ x: pan.x, y: pan.y, zoom: fit.zoom * zoom }), [pan, fit, zoom]);

  const select = useCallback(id => {
    setOwn(id);
    onSelect?.(id);
  }, [onSelect]);

  const hitTest = useCallback((x, y) => {
    let best = null;
    for (const [id, point] of layout.positions) {
      if (id === 'subject') continue;
      const at = pointInView(point, camera, size.width || 900, size.height || 600);
      const distance = Math.hypot(at.x - x, at.y - y);
      if (distance <= Math.max(10, at.r + 6) && (!best || distance < best.distance)) best = { id, distance };
    }
    return best?.id ?? null;
  }, [layout, camera, size]);

  const focus = useCallback(address => {
    const point = layout.positions.get(address);
    if (!point) return;
    setPan({ x: (size.width || 900) / 2 - point.x, y: (size.height || 600) / 2 - point.y });
    setZoom(1.35);
    select(address);
  }, [layout, size, select]);

  const home = () => { setPan({ x: 0, y: 0 }); setZoom(1); };

  const fullscreen = () => {
    const element = wrap.current;
    if (!element) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else element.requestFullscreen?.();
  };

  const dataRef = useRef({});
  dataRef.current = {
    subjectAddress: graph?.root ?? null,
    nodes: view.shown,
    clusters: view.clusters,
    layout,
    camera,
    selected,
    running,
    replayKey: replay,
    onPan: (dx, dy) => setPan(current => ({ x: current.x + dx / camera.zoom, y: current.y + dy / camera.zoom })),
    onZoom: delta => setZoom(current => Math.min(3, Math.max(0.45, current * (delta > 0 ? 0.92 : 1.08)))),
    onPick: (x, y) => { const id = hitTest(x, y); if (id) select(id); },
  };

  const counts = graph?.counts ?? { discovered: 0, transactions: 0 };
  const empty = counts.discovered === 0;

  return <div className="ns-stage" ref={wrap}>
    <div className="ns-canvas-wrap">
      <NetworkCanvas dataRef={dataRef} label="Investigation network"/>
      {empty && <p className="ns-empty">No direct counterparty appears in the pages read. The subject wallet is shown alone; nothing has been added to fill the frame.</p>}
      <div className="ns-controls">
        <button type="button" onClick={() => setZoom(current => Math.max(0.45, current * 0.9))} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => setZoom(current => Math.min(3, current * 1.1))} aria-label="Zoom in">+</button>
        <button type="button" onClick={home}>Fit network</button>
        <button type="button" disabled={!selected} onClick={() => focus(selected)}>Focus selected</button>
        <button type="button" onClick={home}>Return to subject</button>
        <button type="button" onClick={fullscreen}>Fullscreen</button>
        <button type="button" onClick={() => setReplay(value => value + 1)}>Replay visualization</button>
      </div>
      <NetworkLegend/>
      <NetworkTraceGuide active={!!selected}/>
    </div>
    <div className="ns-foot">
      <p className="ns-counts">
        <b>{counts.discovered}</b> {counts.discovered === 1 ? 'counterparty' : 'counterparties'} discovered
        {' · '}<b>{view.counts.displayed}</b> displayed
        {view.counts.aggregated > 0 && <span data-tone="warn"> · {view.counts.aggregated} grouped</span>}
        {' · '}<b>{counts.transactions}</b> {counts.transactions === 1 ? 'transaction' : 'transactions'}
      </p>
      <fieldset className="ns-size">
        <legend>Node size</legend>
        {SIZE_METRICS.map(([id, label]) => <button key={id} type="button" aria-pressed={sizeBy === id}
          disabled={id === 'value' && !graph?.hasValue}
          title={id === 'value' && !graph?.hasValue ? 'No priced legs in this capture yet, so value cannot size a node.' : undefined}
          onClick={() => setSizeBy(id)}>{label}</button>)}
      </fieldset>
      <NetworkEvidenceList nodes={sized} clusters={view.clusters} selected={selected} onSelect={select}/>
    </div>
  </div>;
}