import { useEffect, useRef } from 'react';
import { cameraTransform } from '@/lib/money-flow-explorer';

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const UI = 'Inter, Arial, sans-serif';

// Direction tone. Mint arrives, coral leaves, cyan exchanges both ways, violet
// touches a bridge, amber is an unresolved association, gray carries no price.
const toneOf = edge => {
  if (edge.program) return '#475569';
  if (edge.bridge) return '#9945ff';
  if (!edge.usd) return '#64748b';
  if (edge.direction === 'in') return '#14e8b5';
  if (edge.direction === 'out') return '#f05268';
  if (edge.direction === 'context') return '#94a3b8';
  return '#38bdf8';
};

const nodeTone = node => {
  if (node.subject) return '#14e8b5';
  if (node.other) return '#94a3b8';
  if (node.bridge) return '#9945ff';
  if (node.entity) return '#f5b942';
  if (node.direction === 'in') return '#38bdf8';
  if (node.direction === 'out') return '#f05268';
  if (node.direction === 'bidirectional') return '#38bdf8';
  return '#94a3b8';
};

const shortUsd = value => {
  const number = Number(value) || 0;
  const abs = Math.abs(number);
  if (abs >= 1e9) return `$${(number / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(number / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(number / 1e3).toFixed(1)}K`;
  return `$${number.toFixed(2)}`;
};

// A wallet whose legs carry no price point has no dollar value. It is labelled
// unpriced, never valued at zero.
const valueText = (node, value) => (value > 0
  ? shortUsd(value)
  : node.unpriced > 0 ? 'unpriced' : shortUsd(0));

// The financial map. One coordinate space: the layout is computed in the model,
// the camera transforms it, and the pointer is resolved by the browser against
// the same transformed elements, so a click after zoom and pan lands on the node
// it visibly covers.
export default function FlowCanvas({
  model, playback, selection, onSelect, camera, onWheel, onPanStart, onPanMove, onPanEnd,
  particles, showLabels, title, subject, svgRef, dimmed,
}) {
  const localRef = useRef(null);
  const hostRef = useRef(null);
  const view = model.view;

  const setRefs = element => {
    localRef.current = element;
    if (svgRef) svgRef.current = element;
  };

  useEffect(() => {
    const element = hostRef.current;
    if (!element) return undefined;
    const wheel = event => {
      // Zoom is the explorer's, not the page's, while the pointer is on the map.
      event.preventDefault();
      onWheel?.(event);
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [onWheel]);

  const visibleEdge = edge => !playback || (playback.byEdge.get(edge.id)?.count ?? 0) > 0;
  const liveUsd = edge => (playback ? playback.byEdge.get(edge.id)?.usd ?? 0 : edge.usd);
  const liveCount = edge => (playback ? playback.byEdge.get(edge.id)?.count ?? 0 : edge.count);
  const nodeLive = node => (playback ? playback.byNode.get(node.id) ?? null : null);

  const selectedNode = selection?.kind === 'node' ? selection.id : null;
  const selectedEdge = selection?.kind === 'edge' ? selection.id : null;
  // A bidirectional counterparty is drawn once per side; both aliases light up.
  const selectedAddress = selectedNode
    ? (view.nodes.find(node => node.id === selectedNode)?.address || selectedNode)
    : null;
  const related = new Set();
  if (selectedNode) {
    for (const edge of view.edges) {
      if (edge.source === selectedNode || edge.target === selectedNode) {
        related.add(edge.id);
        related.add(edge.source);
        related.add(edge.target);
      }
    }
  }
  const alpha = (kind, id) => {
    if (dimmed) return 0.25;
    if (!selectedNode && !selectedEdge) return 1;
    if (kind === 'node') return id === selectedNode || related.has(id) ? 1 : 0.18;
    if (id === selectedEdge) return 1;
    return related.has(id) ? 0.85 : 0.12;
  };

  // Labels are keyed by the visual instance, not by the wallet: a bidirectional
  // counterparty has two instances and each keeps its own block.
  const labelByKey = new Map(view.labels.map(label => [label.key ?? label.id, label]));

  return <div className="mfx-canvas-host" ref={hostRef}>
    <svg
      ref={setRefs}
      className="mfx-canvas"
      viewBox={`0 0 ${view.width} ${view.height}`}
      role="group"
      aria-label={`Money flow for ${subject}`}
      onPointerDown={onPanStart}
      onPointerMove={onPanMove}
      onPointerUp={onPanEnd}
      onPointerLeave={onPanEnd}
      onPointerCancel={onPanEnd}
    >
      <defs>
        <radialGradient id="mfx-subject" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#14e8b5" />
          <stop offset="100%" stopColor="#0b7f63" />
        </radialGradient>
        <filter id="mfx-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Export context: the investigation, the subject and the pricing basis
          travel inside the SVG, so a PNG carries them. */}
      <g className="mfx-export-head">
        <text x={view.width - 12} y={18} textAnchor="end" fill="#64748b" fontSize="9.5" fontFamily={UI} letterSpacing="1.4">
          SOLTRACE · MONEY FLOW
        </text>
        <text x={12} y={18} fill="#94a3b8" fontSize="9.5" fontFamily={MONO}>{title}</text>
      </g>

      <g transform={cameraTransform(camera)}>
        {view.columns.map(column => <g key={column.id}>
          <line x1={column.at} x2={column.at} y1={40} y2={view.height - 34}
            stroke="#263449" strokeOpacity="0.4" strokeDasharray="3 6" />
          <text x={column.at} y={34} textAnchor="middle" fill="#64748b" fontSize="9" fontFamily={UI} letterSpacing="1.5">
            {column.label}
          </text>
        </g>)}

        {/* Connections, drawn under the nodes so no link crosses the subject. */}
        {view.edges.map(edge => {
          if (!visibleEdge(edge)) return null;
          const tone = toneOf(edge);
          const width = Math.max(3, edge.width * (playback ? Math.min(1, 0.4 + 0.6 * (liveCount(edge) / Math.max(1, edge.count))) : 1));
          const active = selectedEdge === edge.id;
          return <g key={edge.id} opacity={alpha('edge', edge.id)}>
            {/* A closed ribbon: the value is the width, not a hairline. */}
            <path d={edge.ribbon} fill={tone} fillOpacity={active ? 0.58 : edge.dashed ? 0.14 : 0.3} />
            <path d={edge.path} fill="none" stroke={tone} strokeWidth={Math.max(1, Math.min(2.6, width / 6))}
              strokeOpacity={active ? 0.95 : 0.55} strokeLinecap="round"
              strokeDasharray={edge.dashed ? '5 5' : undefined} />
            <path d={edge.ribbon} fill="transparent" style={{ cursor: 'pointer' }}
              onPointerDown={event => event.stopPropagation()}
              onClick={event => { event.stopPropagation(); onSelect?.({ kind: 'edge', id: edge.id, edge }); }} />
          </g>;
        })}

        {/* Particles run along the real path, from sender to receiver. */}
        {particles && view.edges.filter(visibleEdge).slice(0, 26).map(edge => <circle
          key={`p:${edge.id}`} r={Math.min(2.6, 1.2 + edge.width * 0.24)} fill={toneOf(edge)}
          opacity={alpha('edge', edge.id)} pointerEvents="none">
          <animateMotion dur={`${(3.2 - Math.min(1.9, edge.width / 4)).toFixed(2)}s`} repeatCount="indefinite" path={edge.path} />
        </circle>)}

        {view.nodes.map(node => {
          const tone = nodeTone(node);
          const label = labelByKey.get(node.key);
          const block = node.block;
          const active = selectedNode === node.id || (!!selectedAddress && node.address === selectedAddress);
          const lines = node.lines ?? label?.lines ?? [];
          const toneOfLine = line => (line.tone === 'in' ? '#14e8b5'
            : line.tone === 'out' ? '#f05268'
              : line.tone === 'context' ? '#38bdf8'
                : line.tone === 'address' ? '#8fa3bb'
                  : line.tone === 'meta' ? '#7c8ba1' : '#e6edf7');
          return <g key={node.key} opacity={alpha('node', node.id)}
            className="mfx-node"
            role="button"
            tabIndex={0}
            aria-label={`${node.subject ? 'Subject wallet' : node.other ? 'Grouped wallets' : 'Wallet'} ${node.id || node.label || ''}`}
            style={{ cursor: 'pointer' }}
            onPointerDown={event => event.stopPropagation()}
            onClick={event => { event.stopPropagation(); onSelect?.({ kind: node.other ? 'group' : 'node', id: node.id, node }); }}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect?.({ kind: node.other ? 'group' : 'node', id: node.id, node });
              }
            }}>
            {node.subject && <rect x={block.x - 6} y={block.y - 6} width={block.w + 12} height={block.h + 12}
              rx="10" fill="#14e8b5" opacity="0.1" />}
            <rect x={block.x} y={block.y} width={block.w} height={block.h} rx="6"
              fill={node.other ? '#0b1120' : '#0d1726'} fillOpacity={node.other ? 0.88 : 0.94}
              stroke={active ? '#ffffff' : tone}
              strokeOpacity={active ? 0.95 : node.subject ? 0.8 : 0.4}
              strokeWidth={active ? 1.8 : 1}
              strokeDasharray={node.other ? '4 3' : undefined} />
            <rect x={block.x} y={block.y} width="3.5" height={block.h} rx="1.75"
              fill={tone} fillOpacity={node.other ? 0.65 : 0.9} />
            {showLabels && lines.map((line, index) => <text
              key={`${node.key}:${index}`}
              x={block.x + 11}
              y={block.y + 12 + index * 14}
              fill={toneOfLine(line)}
              fontSize={line.tone === 'name' ? 12.5 : line.tone === 'address' ? 10.5 : line.tone === 'meta' ? 10 : 13}
              fontWeight={line.tone === 'name' ? 600 : line.tone === 'amount' ? 500 : 400}
              fontFamily={line.tone === 'name' ? UI : MONO}>
              {line.text}
            </text>)}
            {active && <rect x={block.x - 3} y={block.y - 3} width={block.w + 6} height={block.h + 6}
              rx="8" fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.4" />}
          </g>;
        })}
      </g>

      <text x={12} y={view.height - 10} fill="#64748b" fontSize="9" fontFamily={UI}>
        Historical pricing at each leg · observation, not attribution
      </text>
    </svg>
  </div>;
}