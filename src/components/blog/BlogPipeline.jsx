// The processing pipeline, drawn as a diagram. It shows the order of the stages,
// not a transaction graph: no wallet, amount or result appears here.
const STAGES = [
  {
    n: '01',
    title: 'Transaction retrieval',
    lines: ['Helius Enhanced Transactions', '100 per page, finalized only'],
    color: '#14e8b5',
  },
  {
    n: '02',
    title: 'Historical pricing',
    lines: ['CoinGecko at block time', 'source and confidence per leg'],
    color: '#38bdf8',
  },
  {
    n: '03',
    title: 'Reconciliation',
    lines: ['duplicates collapse, round', 'trips allocated, exits classified'],
    color: '#9945ff',
  },
  {
    n: '04',
    title: 'Visual investigation',
    lines: ['overview, route map,', 'assets, evidence'],
    color: '#f5b942',
  },
];

const TEXT = 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function Stage({ stage, x, y, width, height }) {
  return <g>
    <rect x={x} y={y} width={width} height={height} rx="12" fill="rgba(19,29,45,0.6)"
      stroke="rgba(38,52,73,0.9)" strokeWidth="1" />
    <rect x={x} y={y} width="3" height={height} rx="1.5" fill={stage.color} opacity="0.75" />
    <text x={x + 18} y={y + 26} fill={stage.color} fontFamily={MONO} fontSize="10.5" letterSpacing="1.6">{stage.n}</text>
    <text x={x + 18} y={y + 50} fill="#f1f5f9" fontFamily={TEXT} fontSize="15" fontWeight="600">{stage.title}</text>
    {stage.lines.map((line, index) => <text key={line} x={x + 18} y={y + 74 + index * 16}
      fill="#93a4b8" fontFamily={TEXT} fontSize="11.5">{line}</text>)}
  </g>;
}

function Arrow({ from, to, vertical = false }) {
  const mid = (from + to) / 2;
  return vertical
    ? <g stroke="rgba(20,232,181,0.45)" strokeWidth="1.4" fill="none">
      <path d={`M170,${from} V${to}`} />
      <path d={`M166,${to - 5} L170,${to} L174,${to - 5}`} strokeLinecap="round" strokeLinejoin="round" />
    </g>
    : <g stroke="rgba(20,232,181,0.45)" strokeWidth="1.4" fill="none">
      <path d={`M${from},${mid} H${to}`} />
      <path d={`M${to - 5},${mid - 4} L${to},${mid} L${to - 5},${mid + 4}`} strokeLinecap="round" strokeLinejoin="round" />
    </g>;
}

export default function BlogPipeline() {
  return <>
    {/* Wide: four stages left to right. */}
    <svg className="st-pipe st-pipe--wide" viewBox="0 0 1040 190" role="img"
      aria-labelledby="pipeline-title-wide">
      <title id="pipeline-title-wide">How SOLTRACE processes an investigation: transaction retrieval, historical pricing, reconciliation, then the visual investigation.</title>
      {STAGES.map((stage, index) => <Stage key={stage.n} stage={stage} x={index * 264} y={16} width={232} height={122} />)}
      {[0, 1, 2].map(index => <Arrow key={index} from={232 + index * 264 + 4} to={264 + index * 264 - 6} />)}
    </svg>

    {/* Narrow: the same stages stacked, so the labels stay legible on a phone. */}
    <svg className="st-pipe st-pipe--narrow" viewBox="0 0 360 520" role="img"
      aria-labelledby="pipeline-title-narrow">
      <title id="pipeline-title-narrow">How SOLTRACE processes an investigation: transaction retrieval, historical pricing, reconciliation, then the visual investigation.</title>
      {STAGES.map((stage, index) => <Stage key={stage.n} stage={stage} x={10} y={index * 126} width={340} height={106} />)}
      {[0, 1, 2].map(index => <Arrow key={index} from={index * 126 + 108} to={(index + 1) * 126 - 2} vertical />)}
    </svg>
  </>;
}