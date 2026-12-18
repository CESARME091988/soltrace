// Conceptual cover artwork: a subject node with flows to counterparties, in the
// brand palette. It carries no amounts, no addresses and no results, because it
// is decoration, not a chart of anything.
const SUBJECT = { x: 700, y: 315, r: 15 };

const LINKS = [
  { x: 906, y: 168, r: 7, color: '#14e8b5', c1: [778, 292], c2: [862, 204], dur: 6.5, delay: 0 },
  { x: 972, y: 302, r: 6, color: '#38bdf8', c1: [800, 316], c2: [898, 312], dur: 8, delay: 1.2 },
  { x: 906, y: 452, r: 8, color: '#9945ff', c1: [790, 358], c2: [858, 424], dur: 7.2, delay: 0.6 },
  { x: 1086, y: 208, r: 5, color: '#14e8b5', c1: [958, 174], c2: [1024, 190], dur: 9, delay: 2 },
  { x: 1128, y: 388, r: 6, color: '#f5b942', c1: [1008, 322], c2: [1078, 356], dur: 8.4, delay: 1.6 },
  { x: 842, y: 528, r: 5, color: '#64748b', c1: [742, 400], c2: [788, 486], dur: 10, delay: 2.6 },
];

const curve = ({ x, y, c1, c2 }) => `M${SUBJECT.x},${SUBJECT.y} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${x},${y}`;

export default function CoverArt({ idPrefix = 'cover' }) {
  const id = name => `${idPrefix}-${name}`;
  return <svg className="st-cover-svg" viewBox="0 0 1200 630" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id('bg')} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#0a101d" />
        <stop offset="0.55" stopColor="#070a12" />
        <stop offset="1" stopColor="#05070d" />
      </linearGradient>
      <radialGradient id={id('halo')}>
        <stop stopColor="#14e8b5" stopOpacity="0.22" />
        <stop offset="0.55" stopColor="#14e8b5" stopOpacity="0.05" />
        <stop offset="1" stopColor="#14e8b5" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('violet')}>
        <stop stopColor="#9945ff" stopOpacity="0.18" />
        <stop offset="1" stopColor="#9945ff" stopOpacity="0" />
      </radialGradient>
      <pattern id={id('grid')} width="64" height="64" patternUnits="userSpaceOnUse">
        <path d="M64 0H0V64" fill="none" stroke="#1b2740" strokeWidth="1" />
      </pattern>
      <linearGradient id={id('fade')} x1="0" y1="0" x2="1" y2="0">
        <stop stopColor="#000" stopOpacity="0" />
        <stop offset="0.42" stopColor="#fff" stopOpacity="1" />
      </linearGradient>
      <mask id={id('gridmask')}>
        <rect width="1200" height="630" fill={`url(#${id('fade')})`} />
      </mask>
    </defs>

    <rect width="1200" height="630" fill={`url(#${id('bg')})`} />
    <rect width="1200" height="630" fill={`url(#${id('grid')})`} opacity="0.3" mask={`url(#${id('gridmask')})`} />
    <ellipse cx="760" cy="320" rx="420" ry="330" fill={`url(#${id('halo')})`} />
    <ellipse cx="1120" cy="430" rx="260" ry="230" fill={`url(#${id('violet')})`} />

    {LINKS.map(link => {
      const d = curve(link);
      return <g key={`${link.x}-${link.y}`}>
        <path d={d} fill="none" stroke={link.color} strokeWidth="7" strokeOpacity="0.09" strokeLinecap="round" />
        <path d={d} fill="none" stroke={link.color} strokeWidth="1.4" strokeOpacity="0.26" strokeLinecap="round"
          strokeDasharray={link.r === 5 ? '3 6' : undefined} />
        <path d={d} fill="none" stroke={link.color} strokeWidth="2.2" strokeLinecap="round"
          className="st-cover-packet"
          style={{ strokeDasharray: '26 620', animationDuration: `${link.dur}s`, animationDelay: `${link.delay}s` }} />
      </g>;
    })}

    {LINKS.map(link => <g key={`n-${link.x}-${link.y}`}>
      <circle cx={link.x} cy={link.y} r={link.r * 2.8} fill={link.color} opacity="0.08" />
      <circle cx={link.x} cy={link.y} r={link.r} fill={link.color} opacity="0.9" />
      <circle cx={link.x} cy={link.y} r={link.r * 1.9} fill="none" stroke={link.color} strokeOpacity="0.3" strokeWidth="1" />
    </g>)}

    <g>
      <circle cx={SUBJECT.x} cy={SUBJECT.y} r="58" fill={`url(#${id('halo')})`} />
      <circle cx={SUBJECT.x} cy={SUBJECT.y} r="34" fill="none" stroke="#14e8b5" strokeOpacity="0.34" strokeWidth="1.2" />
      <circle cx={SUBJECT.x} cy={SUBJECT.y} r={SUBJECT.r} fill="#14e8b5" />
      <circle cx={SUBJECT.x} cy={SUBJECT.y} r={SUBJECT.r + 7} fill="none" stroke="#14e8b5" strokeOpacity="0.55" strokeWidth="1.4"
        className="st-cover-pulse" />
    </g>
  </svg>;
}