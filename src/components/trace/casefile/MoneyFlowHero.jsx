import { useState } from 'react';
import { Network, Route } from 'lucide-react';

// The hero: money read left to right. Thickness is value, a solid line is traced,
// a dashed line is not, and churn is one greyed node that never joins the chain.
const COLUMNS = [72, 286, 500, 714, 928];
const NODE_W = 152;
const NODE_H = 54;
const ROW = 72;
const TITLES = ['Sources', 'Subject wallet', 'Swaps', 'Exits', 'Destinations'];

const clip = (text, max) => (text && text.length > max ? `${text.slice(0, max - 1)}…` : text ?? '');

export default function MoneyFlowHero({ model, network, onNode, activeId }) {
  const [view, setView] = useState('flow');
  const nodes = model.nodes;
  const height = Math.max(...COLUMNS.map((_, column) => nodes.filter(node => node.column === column).length), 1) * ROW + 46;
  const positioned = new Map();
  for (let column = 0; column < COLUMNS.length; column += 1) {
    const list = nodes.filter(node => node.column === column);
    const total = list.length * ROW;
    list.forEach((node, index) => {
      positioned.set(node.id, { x: COLUMNS[column], y: (height - total) / 2 + index * ROW + 12 });
    });
  }

  return <section className="cf-hero" aria-labelledby="cf-hero-title">
    <div className="cf-hero-head">
      <h2 id="cf-hero-title">Follow the money</h2>
      <p>Every line is a transfer read from a retrieved page, in the direction it settled. Select any node to read the transactions behind it.</p>
    </div>
    <div className="cf-tabs" role="tablist" aria-label="Money flow view">
      <button type="button" role="tab" aria-selected={view === 'flow'} onClick={() => setView('flow')}><Route size={13} aria-hidden="true"/> Flow</button>
      <button type="button" role="tab" aria-selected={view === 'network'} onClick={() => setView('network')}><Network size={13} aria-hidden="true"/> Network view</button>
    </div>

    {view === 'network' ? <div className="cf-hero-network">{network ?? <p className="cf-empty">The network view is not available for this trace.</p>}</div> : <>
      <div className="cf-hero-scroll">
        <svg className="cf-hero-svg" viewBox={`0 0 1090 ${height}`} role="img" aria-label="Sources, subject wallet, swaps, exits and destinations, with line thickness showing value">
          {COLUMNS.map((x, index) => <text key={x} x={x} y={16} fill="#8fa0b5" fontSize="10" letterSpacing="1.6">{TITLES[index].toUpperCase()}</text>)}
          {model.links.map(link => {
            const from = positioned.get(link.from);
            const to = positioned.get(link.to);
            if (!from || !to) return null;
            const x1 = from.x + NODE_W;
            const y1 = from.y + NODE_H / 2;
            const x2 = to.x;
            const y2 = to.y + NODE_H / 2;
            const mid = (x1 + x2) / 2;
            const stroke = link.state === 'unresolved' ? '#f5b942' : link.state === 'churn' ? '#64748b' : '#14e8b5';
            return <path key={`${link.from}-${link.to}`} d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`} fill="none" stroke={stroke}
              strokeWidth={link.width} strokeOpacity={link.state === 'churn' ? 0.35 : 0.55}
              strokeDasharray={link.state === 'traced' ? undefined : '7 5'}/>;
          })}
          {nodes.map(node => {
            const spot = positioned.get(node.id);
            if (!spot) return null;
            const churn = node.state === 'churn';
            const unresolved = node.state === 'unresolved';
            return <g key={node.id} className="cf-node-hit" tabIndex={0} role="button"
              aria-label={`${node.label}. ${node.sub}. Open evidence.`}
              onClick={() => onNode(node)}
              onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onNode(node); } }}>
              <rect className="cf-node-box" x={spot.x} y={spot.y} width={NODE_W} height={NODE_H} rx="9"
                fill={churn ? 'rgba(100,116,139,0.10)' : unresolved ? 'rgba(245,185,66,0.07)' : 'rgba(19,29,45,0.85)'}
                stroke={activeId === node.id ? '#14e8b5' : churn ? 'rgba(100,116,139,0.5)' : unresolved ? 'rgba(245,185,66,0.5)' : 'rgba(38,52,73,1)'}
                strokeDasharray={unresolved ? '5 4' : undefined}/>
              <text x={spot.x + 12} y={spot.y + 22} fill={churn ? '#94a3b8' : '#eef5fb'} fontSize="12.5">{clip(node.label, 21)}</text>
              <text x={spot.x + 12} y={spot.y + 40} fill={churn ? '#64748b' : '#8fa0b5'} fontSize="10.5">{clip(node.sub, 26)}</text>
            </g>;
          })}
        </svg>
      </div>
      <div className="cf-hero-legend">
        <span><i aria-hidden="true"/>traced</span>
        <span><i className="dashed" aria-hidden="true"/>unresolved</span>
        <span><i className="churn" aria-hidden="true"/>pass-through churn, excluded</span>
        <span>{model.pricedFlow ? 'line thickness shows historical USD; unpriced paths use the thinnest line' : 'line thickness is transfer count, unpriced'}</span>
      </div>
    </>}
  </section>;
}