import { useMemo, useRef } from 'react';
import {
  ArrowLeftRight, BarChart3, ChevronDown, DollarSign, FileDown, FileText,
  ListOrdered, Maximize2, Minimize2, Network, Radar, Share2, StickyNote, Wallet, Waypoints,
} from 'lucide-react';
import { useSize } from '@/hooks/use-size';
import '@/components/trace/map.css';

const ICONS = {
  value: DollarSign,
  summary: FileText,
  signals: Radar,
  holdings: Wallet,
  history: BarChart3,
  counterparties: Share2,
  priced: ListOrdered,
  timeline: Waypoints,
  transfers: ArrowLeftRight,
  bridges: Network,
  case: StickyNote,
  report: FileDown,
};

const NODE_H = 72;
const NODE_OPEN_H = 158;
const GAP_Y = 14;

function nodeHeight(expanded, id) {
  return expanded.has(id) ? NODE_OPEN_H : NODE_H;
}

function shortWallet(value) {
  const text = String(value ?? '');
  return text.length > 18 ? `${text.slice(0, 6)}…${text.slice(-6)}` : text;
}

// Positions are derived from the expanded set alone, so the connector curves and
// the node boxes always agree without measuring each card.
function buildLayout(sections, expanded, width) {
  if (width < 880) {
    const rootH = 116;
    const indent = 34;
    const trunkX = 16;
    let cursor = rootH + 34;
    const nodes = sections.map(section => {
      const h = nodeHeight(expanded, section.id);
      const node = { id: section.id, x: indent, y: cursor, w: Math.max(150, width - indent), h };
      node.ax = indent;
      node.ay = cursor + h / 2;
      cursor += h + GAP_Y;
      return node;
    });
    const lastMid = nodes.length ? nodes[nodes.length - 1].ay : rootH;
    return {
      height: Math.max(cursor - GAP_Y, rootH + 40),
      root: { x: 0, y: 0, w: width, h: rootH },
      nodes,
      trunk: `M ${trunkX} ${rootH} V ${lastMid}`,
      paths: nodes.map(node => ({ id: node.id, d: `M ${trunkX} ${node.ay} H ${node.x}` })),
    };
  }
  const rootW = 268;
  const rootH = 152;
  const gapX = 64;
  const colW = Math.min(430, Math.max(210, (width - rootW - gapX * 2) / 2));
  const rootX = (width - rootW) / 2;
  const rightX = rootX + rootW + gapX;
  const leftX = rootX - gapX - colW;
  const half = Math.ceil(sections.length / 2);
  const column = (list, x, side) => {
    let cursor = 0;
    return list.map(section => {
      const h = nodeHeight(expanded, section.id);
      const node = { id: section.id, x, y: cursor, w: colW, h, side };
      node.ax = side === 'right' ? x : x + colW;
      node.ay = cursor + h / 2;
      cursor += h + GAP_Y;
      return node;
    });
  };
  const rightNodes = column(sections.slice(0, half), rightX, 'right');
  const leftNodes = column(sections.slice(half), leftX, 'left');
  const columnHeight = nodes => (nodes.length ? nodes[nodes.length - 1].y + nodes[nodes.length - 1].h : 0);
  const rightH = columnHeight(rightNodes);
  const leftH = columnHeight(leftNodes);
  const height = Math.max(rightH, leftH, rootH) + 20;
  for (const node of [...rightNodes, ...leftNodes]) {
    node.y += (height - (node.side === 'right' ? rightH : leftH)) / 2;
    node.ay = node.y + node.h / 2;
  }
  const root = { x: rootX, y: (height - rootH) / 2, w: rootW, h: rootH };
  const nodes = [...rightNodes, ...leftNodes];
  const paths = nodes.map(node => {
    const fromX = node.side === 'right' ? rootX + rootW : rootX;
    const toX = node.ax;
    const y1 = root.y + rootH / 2;
    const dx = (toX - fromX) / 2;
    return { id: node.id, d: `M ${fromX} ${y1} C ${fromX + dx} ${y1} ${toX - dx} ${node.ay} ${toX} ${node.ay}` };
  });
  return { height, root, nodes, trunk: null, paths };
}

export default function InvestigationMap({
  title, wallet, figures, sections, expanded, onToggle, onOpen,
  onExpandAll, onCollapseAll, lastOpened,
}) {
  const stage = useRef(null);
  const size = useSize(stage);
  const width = size?.width ?? 0;
  const model = useMemo(
    () => (width ? buildLayout(sections, expanded, width) : null),
    [sections, expanded, width],
  );

  return <div className="map-wrap">
    <div className="map-head">
      <div className="map-head-text">
        <h2>Investigation map</h2>
        <p>Select a section to open it. Expand a node to preview what it holds.</p>
      </div>
      <div className="map-actions">
        <button type="button" className="map-btn" onClick={onExpandAll}><Maximize2 size={13} aria-hidden="true" /> Expand all</button>
        <button type="button" className="map-btn" onClick={onCollapseAll}><Minimize2 size={13} aria-hidden="true" /> Collapse</button>
      </div>
    </div>

    <div className="map-stage" ref={stage} style={model ? { height: model.height } : { minHeight: 420 }}>
      {model && <>
        <svg className="map-svg" width={width} height={model.height} aria-hidden="true" focusable="false">
          {model.trunk && <path className="map-link" d={model.trunk} />}
          {model.paths.map(path => <path key={path.id} className="map-link" data-active={path.id === lastOpened} d={path.d} />)}
          {model.nodes.map(node => <circle
            key={node.id}
            className="map-anchor"
            data-active={node.id === lastOpened}
            cx={node.ax}
            cy={node.ay}
            r="2.5"
          />)}
        </svg>

        <div className="map-root" style={{ left: model.root.x, top: model.root.y, width: model.root.w, height: model.root.h }}>
          <span className="map-root-eyebrow">Investigation</span>
          <strong className="map-root-title">{title}</strong>
          <code className="map-root-wallet">{shortWallet(wallet)}</code>
          <div className="map-root-figs">
            {figures.map(figure => <span key={figure}>{figure}</span>)}
          </div>
        </div>

        {sections.map(section => {
          const node = model.nodes.find(item => item.id === section.id);
          if (!node) return null;
          const Icon = ICONS[section.id] ?? FileText;
          const open = expanded.has(section.id);
          return <div
            key={section.id}
            className="map-node"
            data-open={open}
            data-last={section.id === lastOpened}
            style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
          >
            <button type="button" className="map-node-btn" onClick={() => onOpen(section.id)} aria-label={`Open ${section.title}`}>
              <span className="map-node-icon"><Icon size={14} aria-hidden="true" /></span>
              <span className="map-node-body">
                <span className="map-node-title">{section.title}</span>
                {open && <span className="map-node-note">{section.note}</span>}
                <span className="map-node-cta">Open section</span>
              </span>
            </button>
            <button
              type="button"
              className="map-toggle"
              aria-expanded={open}
              aria-label={`${open ? 'Collapse' : 'Expand'} ${section.title}`}
              onClick={() => onToggle(section.id)}
            >
              <ChevronDown size={13} aria-hidden="true" className={open ? 'map-chevron-open' : undefined} />
            </button>
          </div>;
        })}
      </>}
    </div>
  </div>;
}