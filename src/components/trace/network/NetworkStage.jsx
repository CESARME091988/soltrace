import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NetworkCanvas from '@/components/trace/network/NetworkCanvas';
import NetworkLegend from '@/components/trace/network/NetworkLegend';
import NetworkEvidenceList from '@/components/trace/network/NetworkEvidenceList';
import { aggregateNodes, sizedNodes } from '@/lib/network-graph';
import { centerOn, fitCamera, layoutNetwork, pickNode, pinchPan } from '@/lib/network-layout';
import '@/components/trace/network/network.css';

// The interactive network.
//
// The graph it is given is the adapter's own output: address-keyed nodes, counts
// that are array lengths, and one edge per observed direction. Above the display
// limit the remainder is grouped and disclosed, never dropped, and the accessible
// list holds every retrieved address including the grouped ones.
//
// One frame size governs everything: the layout, the camera, the pointer hit test
// and fullscreen all read the canvas viewport, which is measured on its own and
// never includes the footer or the evidence list. The fitted camera also reserves
// the room the toolbar and the legend permanently occupy, so no wallet is placed
// behind a control.

const SIZE_METRICS = [
  ['transfers', 'Transfers'],
  ['transactions', 'Transactions'],
  ['value', 'USD value'],
];

// What the overlay controls permanently cover, in canvas pixels.
const INSETS = { top: 46, right: 10, bottom: 66, left: 10 };

const TWEEN_MS = 420;

export default function NetworkStage({ graph, running = false, selected: controlled = undefined, onSelect, labelIds = null, limit: limitProp = null, sizeControl = true, drawn: drawnProp = null, all = null }) {
  const frame = useRef(null);
  const tween = useRef(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [sizeBy, setSizeBy] = useState('transfers');
  const [own, setOwn] = useState(null);
  // A selected wallet that is grouped is promoted into the graph, so a focus
  // action always has a position to move to. Its cluster keeps its membership.
  const [promotedId, setPromotedId] = useState(null);
  const [openCluster, setOpenCluster] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [focusRequest, setFocusRequest] = useState(null);
  const [replay, setReplay] = useState(0);
  // A caller that passes a selection owns it, including the empty selection; a
  // stage given none keeps its own.
  const selected = controlled === undefined ? own : controlled;

  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  panRef.current = pan;
  zoomRef.current = zoom;

  useEffect(() => {
    const element = frame.current;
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
  // A caller that has already decided what to draw passes its own cap; otherwise
  // the stage groups above a limit the frame can hold.
  const limit = limitProp ?? (size.width && size.width < 720 ? 48 : 120);
  const sized = useMemo(() => sizedNodes(graph?.nodes ?? [], sizeBy), [graph, sizeBy]);
  // A caller that has already decided what to draw passes `drawn`; the rest of the
  // population still travels in `graph.nodes`, so a wallet outside the current
  // limit can be promoted and drawn when it is selected.
  const view = useMemo(() => (drawnProp
    ? { shown: drawnProp, clusters: [], counts: { discovered: drawnProp.length, displayed: drawnProp.length, aggregated: 0 } }
    : aggregateNodes(sized, { limit })), [drawnProp, sized, limit]);
  const byId = useMemo(() => new Map(sized.map(node => [node.id, node])), [sized]);
  const promoted = useMemo(() => {
    if (!promotedId) return null;
    if (view.shown.some(node => node.id === promotedId)) return null;
    return byId.get(promotedId) ?? null;
  }, [promotedId, view, byId]);
  const pinned = useMemo(() => (promoted ? [{ ...promoted, promoted: true }] : []), [promoted]);
  const layout = useMemo(() => layoutNetwork({
    nodes: view.shown,
    clusters: view.clusters,
    pinned,
    width: size.width || 900,
    height: size.height || 600,
  }), [view, pinned, size]);
  const drawn = useMemo(() => (pinned.length ? [...view.shown, ...pinned] : view.shown), [view, pinned]);
  const fit = useMemo(() => fitCamera(layout, { width: size.width || 900, height: size.height || 600, insets: INSETS }), [layout, size]);
  // The fitted placement and the reader's own pan are two separate offsets: the
  // fit decides where the network sits, the pan moves it from there.
  const camera = useMemo(() => {
    const z = fit.zoom * zoom;
    return { x: fit.x + pan.x / z, y: fit.y + pan.y / z, zoom: z };
  }, [pan, fit, zoom]);

  // Camera movement is a short eased pan, so a focus reads as the network turning
  // toward the wallet instead of jumping. Reduced motion lands immediately.
  const animateTo = useCallback((target, targetZoom) => {
    cancelAnimationFrame(tween.current);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) { setPan(target); setZoom(targetZoom); return; }
    const from = { ...panRef.current };
    const fromZoom = zoomRef.current;
    const start = performance.now();
    const step = now => {
      const k = Math.min(1, (now - start) / TWEEN_MS);
      const ease = 1 - (1 - k) ** 3;
      setPan({ x: from.x + (target.x - from.x) * ease, y: from.y + (target.y - from.y) * ease });
      setZoom(fromZoom + (targetZoom - fromZoom) * ease);
      if (k < 1) tween.current = requestAnimationFrame(step);
    };
    tween.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(tween.current), []);

  // Zooming keeps the point under the pointer or the pinch where it is.
  const zoomAbout = useCallback((factor, point) => {
    cancelAnimationFrame(tween.current);
    const w = size.width || 900;
    const h = size.height || 600;
    const at = point ?? { x: w / 2, y: h / 2 };
    const current = zoomRef.current;
    const next = Math.min(3, Math.max(0.45, current * factor));
    const applied = next / current;
    setPan(currentPan => pinchPan(currentPan, applied, at, w, h));
    setZoom(next);
  }, [size]);

  const select = useCallback(id => {
    const next = id ?? null;
    setOwn(next);
    onSelect?.(next);
    if (!next) { setPromotedId(null); setOpenCluster(null); return; }
    const cluster = view.clusters.find(item => item.id === next);
    // A cluster is not a wallet: selecting one opens its members instead of
    // pretending it has a wallet's relationships.
    if (cluster) { setOpenCluster(cluster.id); return; }
    const node = byId.get(next);
    if (!node) return;
    setOpenCluster(null);
    setPromotedId(view.shown.some(item => item.id === next) ? null : next);
    setFocusRequest(next);
  }, [view, byId, onSelect]);

  // The camera moves once the node it aims at exists in the layout, which is the
  // render after a grouped wallet is promoted.
  useEffect(() => {
    if (!focusRequest) return;
    const point = layout.positions.get(focusRequest);
    if (!point) return;
    const w = size.width || 900;
    const h = size.height || 600;
    animateTo(centerOn(point, w, h, { zoom: 1.35, fit, insets: INSETS }), 1.35);
    setFocusRequest(null);
  }, [focusRequest, layout, size, animateTo, fit]);

  // Returning to the complete network: the whole graph is framed again and a
  // promoted wallet goes back to its group. The selection itself is kept.
  const home = () => {
    setPromotedId(null);
    animateTo({ x: 0, y: 0 }, 1);
  };

  // A controlled selection that is cleared from outside the canvas (the
  // intelligence panel's return to subject) frames the whole network again.
  const previousSelected = useRef(controlled);
  useEffect(() => {
    const was = previousSelected.current;
    previousSelected.current = controlled;
    if (controlled === undefined) return;
    if (!controlled && was) animateTo({ x: 0, y: 0 }, 1);
  }, [controlled, animateTo]);

  // A wallet selected from outside the canvas (the complete evidence list, the
  // report) is revealed through the same promotion, so a display limit never hides
  // the wallet the reader asked for.
  useEffect(() => {
    if (!controlled) return;
    if (view.shown.some(node => node.id === controlled)) return;
    if (byId.has(controlled)) setPromotedId(controlled);
  }, [controlled, view, byId]);

  const fullscreen = () => {
    const element = frame.current;
    if (!element) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else element.requestFullscreen?.();
  };

  const dataRef = useRef({});
  dataRef.current = {
    subjectAddress: graph?.root ?? null,
    nodes: drawn,
    clusters: view.clusters,
    layout,
    camera,
    selected,
    // Labels the caller prioritised. The canvas still drops any that would
    // collide, so a name is never printed over another name.
    labelIds: labelIds instanceof Set ? labelIds : null,
    running,
    replayKey: replay,
    hit: (x, y) => !!pickNode(layout.positions, camera, size.width || 900, size.height || 600, x, y),
    onPan: (dx, dy) => setPan(current => ({ x: current.x + dx / camera.zoom, y: current.y + dy / camera.zoom })),
    onZoom: (delta, point) => zoomAbout(delta > 0 ? 0.92 : 1.08, point),
    onPinch: (factor, point) => zoomAbout(factor, point),
    onPick: (x, y) => {
      const hit = pickNode(layout.positions, camera, size.width || 900, size.height || 600, x, y);
      if (hit) select(hit.id);
    },
  };

  const counts = graph?.counts ?? { discovered: 0, transactions: 0 };
  const empty = counts.discovered === 0;
  const openMembers = openCluster ? view.clusters.find(cluster => cluster.id === openCluster)?.members.length ?? 0 : 0;

  return <div className="ns-stage">
    <div className="ns-canvas-wrap" ref={frame}>
      <NetworkCanvas dataRef={dataRef} label="Investigation network"/>
      {empty && <p className="ns-empty">No direct counterparty appears in the pages read. The subject wallet is shown alone; nothing has been added to fill the frame.</p>}
      <div className="ns-controls">
        <span className="ns-zoom" role="group" aria-label="Zoom">
          <button type="button" onClick={() => zoomAbout(0.9)} aria-label="Zoom out" title="Zoom out">−</button>
          <button type="button" onClick={() => zoomAbout(1.1)} aria-label="Zoom in" title="Zoom in">+</button>
        </span>
        <button type="button" onClick={home} aria-label="Fit network" title="Fit network">Fit</button>
        <button type="button" disabled={!selected} onClick={() => select(null)} aria-label="Clear selection" title="Clear selection">Clear</button>
        <button type="button" onClick={fullscreen} title="Fullscreen network">Fullscreen</button>
        <button type="button" onClick={() => setReplay(value => value + 1)} title="Replay the visualisation of the retrieved evidence">Replay</button>
      </div>
      <NetworkLegend/>
    </div>
    <div className="ns-foot">
      <p className="ns-counts">
        <b>{counts.discovered}</b> {counts.discovered === 1 ? 'counterparty' : 'counterparties'} discovered
        {/* The split is stated so the reader can add it up: displayed + beyond the
            limit + excluded by filters is the discovered population, and a subject,
            a context node or a repeated visual instance is none of those. */}
        {typeof counts.limited === 'number' && <>
          {' · '}<b>{counts.displayed}</b> displayed
          {' · '}<b>{counts.limited}</b> beyond the wallet limit
          {' · '}<b>{counts.excluded}</b> excluded by filters
          {counts.context > 0 && <>{' · '}<b>{counts.context}</b> context node{counts.context === 1 ? '' : 's'} (not counterparties)</>}
        </>}
        {' · '}<b>{view.counts.displayed}</b> displayed
        {view.counts.aggregated > 0 && <span data-tone="warn"> · {view.counts.aggregated} grouped</span>}
        {counts.limited > 0 && <span data-tone="note"> · {counts.limited} outside the wallet limit</span>}
        {counts.excluded > 0 && <span data-tone="note"> · {counts.excluded} excluded by filters</span>}
        {counts.context > 0 && <span data-tone="note"> · plus {counts.context} bridge/destination context {counts.context === 1 ? 'node' : 'nodes'}, not counterparties</span>}
        {' · '}<b>{counts.transactions}</b> {counts.transactions === 1 ? 'transaction' : 'transactions'}
        {promoted && <span data-tone="note"> · selected wallet shown from its group</span>}
        {openCluster && <span data-tone="note"> · group open: {openMembers} wallets</span>}
      </p>
      {sizeControl && <fieldset className="ns-size">
        <legend>Node size</legend>
        {SIZE_METRICS.map(([id, label]) => <button key={id} type="button" aria-pressed={sizeBy === id}
          disabled={id === 'value' && !graph?.hasValue}
          title={id === 'value' && !graph?.hasValue ? 'No priced legs in this capture yet, so value cannot size a node.' : undefined}
          onClick={() => setSizeBy(id)}>{label}</button>)}
      </fieldset>}
      <NetworkEvidenceList
        shown={view.shown}
        clusters={view.clusters}
        all={all}
        selected={selected}
        openCluster={openCluster}
        onCluster={setOpenCluster}
        onSelect={select}/>
    </div>
  </div>;
}