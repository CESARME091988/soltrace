import { useEffect, useRef, useState } from 'react';
import { ROLE_TONE, compactUsd } from '@/lib/money-flow';

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const UI = 'Inter, Arial, sans-serif';

// Each node reads as a positive amount with the direction it moved: sources
// sent, everything downstream received. No negative figures anywhere.
const nodeLines = node => {
  if (node.other) return [`${node.wallets} wallet${node.wallets === 1 ? '' : 's'}`, compactUsd(node.usd)];
  if (node.role === 'subject') return [`↑ sent ${compactUsd(node.outUsd)}`, `↓ received ${compactUsd(node.inUsd)}`];
  if (node.column === 0) return [`↑ sent ${compactUsd(node.outUsd)}`];
  return [`↓ received ${compactUsd(node.inUsd)}`];
};

// The money flow canvas: one edge per wallet pair, thickness by USD on a log
// scale, particles running in the money direction, and a focus mode that keeps
// one wallet and the path back to the subject at full strength.
export default function MoneyFlowCanvas({ view, focus, animate, cursor, centerOn, onSelect, svgRef }) {
  const localRef = useRef(null);
  const [zoom, setZoom] = useState({ k: 1, tx: 0, ty: 0 });
  const [hover, setHover] = useState(null);
  const drag = useRef(null);

  const setRefs = element => {
    localRef.current = element;
    if (svgRef) svgRef.current = element;
  };

  // Zoom under the pointer, without letting the page scroll away.
  useEffect(() => {
    const element = localRef.current;
    if (!element) return undefined;
    const wheel = event => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const px = ((event.clientX - box.left) / box.width) * view.bounds.width;
      const py = ((event.clientY - box.top) / box.height) * view.bounds.height;
      setZoom(current => {
        const k = Math.min(4, Math.max(0.35, current.k * (event.deltaY < 0 ? 1.14 : 0.88)));
        return { k, tx: px - ((px - current.tx) * k) / current.k, ty: py - ((py - current.ty) * k) / current.k };
      });
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [view.bounds.width, view.bounds.height]);

  // Centre and zoom on the wallet being focused.
  useEffect(() => {
    if (!centerOn) { setZoom({ k: 1, tx: 0, ty: 0 }); return; }
    const node = view.nodes.find(item => item.id === centerOn);
    if (!node) return;
    const k = 1.9;
    setZoom({ k, tx: view.bounds.width / 2 - node.x * k, ty: view.bounds.height / 2 - node.y * k });
  }, [centerOn, view]);

  const live = cursor == null ? null : cursor;
  const edges = live == null ? view.edges : view.edges.filter(edge => !edge.first || edge.first <= live);
  const liveNodes = live == null ? null : new Set([view.wallet, ...edges.flatMap(edge => [edge.source, edge.target])]);
  const nodes = liveNodes ? view.nodes.filter(node => liveNodes.has(node.id)) : view.nodes;
  const dim = (set, id) => (focus && !set.has(id) ? 0.15 : 1);
  const particles = animate ? [...edges].sort((a, b) => b.usd - a.usd).slice(0, 28) : [];

  const startDrag = event => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, tx: zoom.tx, ty: zoom.ty };
  };
  const moveDrag = event => {
    if (!drag.current) return;
    const box = localRef.current.getBoundingClientRect();
    const scale = view.bounds.width / box.width;
    setZoom(current => ({
      ...current,
      tx: drag.current.tx + (event.clientX - drag.current.x) * scale,
      ty: drag.current.ty + (event.clientY - drag.current.y) * scale,
    }));
  };
  const endDrag = () => { drag.current = null; };

  return <svg
    ref={setRefs}
    className="mf-canvas"
    viewBox={`0 0 ${view.bounds.width} ${view.bounds.height}`}
    role="img"
    aria-label={`Money flow from ${view.wallet}`}
    onPointerDown={startDrag}
    onPointerMove={moveDrag}
    onPointerUp={endDrag}
    onPointerLeave={endDrag}
  >
    <defs>
      <marker id="mf-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L8,4 L0,8 Z" fill="#94a3b8" />
      </marker>
    </defs>
    <g transform={`translate(${zoom.tx},${zoom.ty}) scale(${zoom.k})`}>
      {(view.columns ?? []).filter(column => column.count > 0).map(column => <g key={column.label}>
        {view.vertical ? <>
          <line x1={0} x2={view.bounds.width} y1={column.at} y2={column.at} stroke="#263449" strokeOpacity="0.5" strokeDasharray="3 5"/>
          <text x={10} y={column.at - 6} fill="#64748b" fontSize="9.5" fontFamily={UI} letterSpacing="1.2">{column.label}</text>
        </> : <>
          <line x1={column.at} x2={column.at} y1={24} y2={view.bounds.height - 16} stroke="#263449" strokeOpacity="0.45" strokeDasharray="3 5"/>
          <text x={column.at} y={16} textAnchor="middle" fill="#64748b" fontSize="9.5" fontFamily={UI} letterSpacing="1.2">{column.label}</text>
        </>}
      </g>)}
      {edges.map(edge => {
        const active = hover === edge.id;
        return <g key={edge.id} opacity={dim(focus?.edgeIds ?? new Set(), edge.id)}>
          <path d={edge.path} fill="none" stroke={edge.color} strokeWidth={edge.width} strokeOpacity={active ? 0.95 : 0.55} strokeLinecap="round" />
          <path d={edge.path} fill="none" stroke="transparent" strokeWidth={Math.max(14, edge.width + 10)}
            onMouseEnter={() => setHover(edge.id)} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer' }} />
        </g>;
      })}
      {particles.map(edge => <circle key={`p:${edge.id}`} r={Math.min(2.8, 1.3 + edge.width * 0.28)} fill={edge.color}
        opacity={dim(focus?.edgeIds ?? new Set(), edge.id)}>
        <animateMotion dur={`${(3.4 - Math.min(2, edge.width / 4)).toFixed(2)}s`} repeatCount="indefinite" path={edge.path}/>
      </circle>)}
      {nodes.map(node => {
        const tone = ROLE_TONE[node.role] ?? ROLE_TONE.intermediary;
        const outline = node.role === 'final';
        const active = hover === node.id;
        return <g key={node.id} opacity={dim(focus?.nodeIds ?? new Set(), node.id)} style={{ cursor: 'pointer' }}
          onClick={event => { event.stopPropagation(); if (node.address) onSelect?.(node.address); }}
          onMouseEnter={() => setHover(node.id)} onMouseLeave={() => setHover(null)}>
          {node.id === centerOn && <circle cx={node.x} cy={node.y} r={node.r + 7} fill="none" stroke={tone} strokeWidth="1.4" className="mf-pulse"/>}
          <circle cx={node.x} cy={node.y} r={node.r} fill={outline ? '#1b0f16' : tone} fillOpacity={outline ? 1 : 0.85}
            stroke={outline ? '#f05268' : active ? '#f1f5f9' : tone} strokeWidth={outline ? 2.4 : 1.2}/>
          {node.loopCount > 0 && <g>
            <circle cx={node.x + node.r + 6} cy={node.y - node.r - 4} r="7" fill="none" stroke="#b79bff" strokeWidth="1.3" strokeDasharray="3 2"/>
            <text x={node.x + node.r + 6} y={node.y - node.r - 1} textAnchor="middle" fill="#b79bff" fontSize="8" fontFamily={MONO}>{node.loopCount}</text>
          </g>}
          <text x={node.x} y={node.y + node.r + 13} textAnchor="middle" fill="#f1f5f9" fontSize="10.5" fontFamily={MONO}>{node.label}</text>
          {nodeLines(node).map((line, index) => <text key={line} x={node.x} y={node.y + node.r + 25 + index * 11}
            textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily={MONO}>{line}</text>)}
        </g>;
      })}
      {edges.filter(edge => edge.showLabel || hover === edge.id).map(edge => {
        const x = (edge.from.x + edge.to.x) / 2;
        const y = (edge.from.y + edge.to.y) / 2;
        return <g key={`l:${edge.id}`} pointerEvents="none" opacity={dim(focus?.edgeIds ?? new Set(), edge.id)}>
          {edge.swap && <text x={x} y={y - 9} textAnchor="middle" fill="#c4b5fd" fontSize="11" fontFamily={UI}>⇄</text>}
          <text x={x} y={y + 3} textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontFamily={MONO}
            stroke="#080b14" strokeWidth="3" paintOrder="stroke">{edge.label}</text>
        </g>;
      })}
    </g>
    <text x={12} y={view.bounds.height - 12} fill="#94a3b8" fontSize="10.5" fontFamily={UI}>
      Price data by CoinGecko · Observation, not attribution.
    </text>
  </svg>;
}