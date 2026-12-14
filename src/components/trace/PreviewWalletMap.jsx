import { ROLE_TONE } from '@/lib/money-flow';
import { short, validWallet } from '@/lib/trace-model';
import '@/components/trace/preview-map.css';

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const UI = 'Inter, Arial, sans-serif';

// Illustrative only: the shape of a trace, drawn in the same language as the
// money flow map — columns, dashed guides, and particles running with the value.
const WIDTH = 880;
const HEIGHT = 640;

const COLUMNS = [
  { label: 'SOURCES', x: 90 },
  { label: 'SUBJECT', x: 300 },
  { label: 'HOP 1', x: 470 },
  { label: 'HOP 2', x: 640 },
  { label: 'FINAL', x: 800 },
];

const NODES = [
  { id: 'funder', x: 90, y: 210, r: 15, role: 'source', label: 'funder', hint: 'source' },
  { id: 'venue', x: 90, y: 405, r: 13, role: 'source', label: 'exchange', hint: 'source' },
  { id: 'subject', x: 300, y: 305, r: 30, role: 'subject', label: 'your wallet', hint: 'subject' },
  { id: 'hop1a', x: 470, y: 170, r: 15, role: 'intermediary', label: 'hop 1', hint: 'intermediary' },
  { id: 'hop1b', x: 470, y: 450, r: 13, role: 'intermediary', label: 'hop 1', hint: 'intermediary' },
  { id: 'hop2a', x: 640, y: 250, r: 14, role: 'intermediary', label: 'hop 2', hint: 'intermediary' },
  { id: 'hop2b', x: 640, y: 470, r: 12, role: 'intermediary', label: 'hop 2', hint: 'intermediary' },
  { id: 'bridge', x: 800, y: 140, r: 15, role: 'bridge', label: 'bridge', hint: 'cross-chain' },
  { id: 'cex', x: 800, y: 305, r: 15, role: 'cex', label: 'deposit', hint: 'exchange' },
  { id: 'cold', x: 800, y: 480, r: 12, role: 'final', label: 'cold wallet', hint: 'final' },
];

const LINKS = [
  ['funder', 'subject', 4.4],
  ['venue', 'subject', 2.6],
  ['subject', 'hop1a', 3.6],
  ['subject', 'hop1b', 1.9],
  ['hop1a', 'hop2a', 2.8],
  ['hop1b', 'hop2b', 1.5],
  ['hop2a', 'bridge', 2.2],
  ['hop2a', 'cex', 1.4],
  ['hop2b', 'cold', 1.1],
];

const LEGEND = [
  ['source', 'Source'],
  ['subject', 'Subject'],
  ['intermediary', 'Hop'],
  ['bridge', 'Bridge'],
  ['cex', 'CEX'],
  ['final', 'Final'],
];

const byId = new Map(NODES.map(node => [node.id, node]));

function pathFor(from, to) {
  const x1 = from.x + from.r + 6;
  const x2 = to.x - to.r - 8;
  const mid = (x1 + x2) / 2;
  return `M${x1},${from.y} C${mid},${from.y} ${mid},${to.y} ${x2},${to.y}`;
}

export default function PreviewWalletMap({ address = '' }) {
  const typed = validWallet(address) ? short(address) : '';
  return <div className="pm" role="img"
    aria-label="Illustrative wallet map: funding wallets feed the subject wallet, and its value moves through hops to a bridge, an exchange deposit and a cold wallet.">
    <svg className="pm-canvas" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <radialGradient id="pm-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#14e8b5" stopOpacity={typed ? 0.42 : 0.3}/>
          <stop offset="100%" stopColor="#14e8b5" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id="pm-band" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#14e8b5" stopOpacity="0"/>
          <stop offset="55%" stopColor="#14e8b5" stopOpacity="0.14"/>
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0"/>
        </linearGradient>
        <pattern id="pm-dots" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#1e293b"/>
        </pattern>
      </defs>

      <rect width={WIDTH} height={HEIGHT} fill="url(#pm-dots)" opacity="0.6"/>
      <circle cx={300} cy={305} r={250} fill="url(#pm-glow)"/>
      <rect className="pm-sweep" x="-200" y="0" width="200" height={HEIGHT} fill="url(#pm-band)"/>

      {COLUMNS.map(column => <g key={column.label}>
        <line x1={column.x} x2={column.x} y1={96} y2={HEIGHT - 44} stroke="#263449" strokeOpacity="0.55" strokeDasharray="3 5"/>
        <text x={column.x} y={74} textAnchor="middle" fill="#64748b" fontSize="13" fontFamily={UI} letterSpacing="1.2">{column.label}</text>
      </g>)}

      {LINKS.map(([from, to, weight]) => {
        const path = pathFor(byId.get(from), byId.get(to));
        const tone = ROLE_TONE[byId.get(to).role] ?? ROLE_TONE.intermediary;
        return <g key={`${from}-${to}`}>
          <path d={path} fill="none" stroke="#1f2c40" strokeWidth={weight + 6} strokeLinecap="round" strokeOpacity="0.5"/>
          <path d={path} fill="none" stroke="#3b4a61" strokeWidth={weight} strokeLinecap="round" strokeOpacity="0.9"/>
          <circle r={Math.min(4, 2 + weight * 0.42)} fill={tone}>
            <animateMotion dur={`${(5.2 - weight * 0.42).toFixed(2)}s`} repeatCount="indefinite" path={path}/>
          </circle>
        </g>;
      })}

      {NODES.map(node => {
        const tone = ROLE_TONE[node.role] ?? ROLE_TONE.intermediary;
        const subject = node.role === 'subject';
        return <g key={node.id}>
          {subject && <circle cx={node.x} cy={node.y} r={node.r + 14} fill="none" stroke={tone} strokeWidth="1.4" className="pm-pulse"/>}
          <circle cx={node.x} cy={node.y} r={node.r} fill={tone} fillOpacity={subject ? 0.95 : 0.8} stroke={tone} strokeWidth="1.2"/>
          {subject && <circle cx={node.x} cy={node.y} r={node.r * 0.42} fill="#04140f" fillOpacity="0.85"/>}
          <text x={node.x} y={node.y + node.r + 22} textAnchor="middle" fill="#f1f5f9" fontSize={subject ? 16 : 14} fontFamily={MONO}>{subject ? (typed || node.label) : node.label}</text>
          <text x={node.x} y={node.y + node.r + 40} textAnchor="middle" fill="#64748b" fontSize="12" fontFamily={UI}>{node.hint}</text>
        </g>;
      })}
    </svg>

    <div className="pm-top">
      <span>Wallet map preview</span>
      <b><i/>{typed ? 'Subject set' : 'Awaiting a wallet'}</b>
    </div>

    <div className="pm-legend">
      {LEGEND.map(([role, name]) => <span key={role}><i style={{ background: ROLE_TONE[role] }}/>{name}</span>)}
    </div>
  </div>;
}