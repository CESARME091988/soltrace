import { formatUsd } from '@/lib/trace-insights';

const stamp = seconds => (seconds
  ? `${new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`
  : 'time unavailable');

function Sparkline({ values, tone }) {
  const series = values?.length > 1 ? values : [0, 0];
  const step = 100 / (series.length - 1);
  const path = series
    .map((value, index) => `${index ? 'L' : 'M'}${(index * step).toFixed(2)},${(28 - value * 26).toFixed(2)}`)
    .join(' ');
  return <svg className="vm-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d={path} data-tone={tone} />
  </svg>;
}

// Four headline figures. Each one carries a sparkline built from the same
// time buckets as the chart below it.
export default function ValueKpis({ analytics }) {
  const { totals, largest, bridgesUsd, exchangesUsd, sparklines } = analytics;
  const tiles = [
    {
      id: 'netOut', tone: 'out', label: 'Net value out',
      value: formatUsd(totals.netOutUsd),
      note: `${totals.outCount} outgoing · churn excluded`,
      tip: 'Value that left the subject wallet, matched round trips excluded. Value received is counted separately.',
    },
    {
      id: 'received', tone: 'in', label: 'Value received',
      value: formatUsd(totals.receivedUsd),
      note: `${totals.inCount} incoming · churn excluded`,
      tip: 'Value that arrived at the subject wallet from a counterparty, matched round trips excluded.',
    },
    {
      id: 'bridges', tone: 'bridge', label: 'Moved to bridges / CEX',
      value: formatUsd(bridgesUsd + exchangesUsd),
      note: `${formatUsd(bridgesUsd)} bridges · ${formatUsd(exchangesUsd)} exchanges`,
      tip: 'Outgoing value whose destination is a detected bridge request or a labeled exchange wallet. Verified destination settlement is counted separately from bridge initiation.',
    },
    {
      id: 'largest', tone: 'gold', label: 'Largest single transfer',
      value: largest ? formatUsd(largest.usd) : '—',
      note: largest ? `${largest.symbol} · ${stamp(largest.time)}` : 'No priced transfer',
      tip: 'The single priced transfer with the highest USD value at the time it moved.',
    },
  ];
  return <div className="vm-kpis">
    {tiles.map(tile => <article key={tile.id} className="vm-kpi" data-tone={tile.tone} title={tile.tip}>
      <span className="vm-kpi-label">{tile.label}</span>
      <strong className="vm-kpi-value">{tile.value}</strong>
      <span className="vm-kpi-note">{tile.note}</span>
      <Sparkline values={sparklines?.[tile.id]} tone={tile.tone} />
    </article>)}
  </div>;
}