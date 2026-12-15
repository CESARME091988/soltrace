import { formatUnits } from '@/components/Amount';
import { formatUsd, usdValue } from '@/lib/trace-insights';

function StatCard({ label, value, usd }) {
  return <article className="sc-stat">
    <span className="sc-stat-label">{label}</span>
    <strong className="sc-stat-value">{value}</strong>
    <span className="sc-stat-usd">{usd}</span>
  </article>;
}

// Four figures from the snapshot: how much was read, what came in, what went
// out, and what the wallet holds now.
export default function SharedStats({ snapshot, balances, solPrice }) {
  const sol = snapshot?.tokens?.find(t => t.token === 'SOL');
  const solValue = (units, decimals) => {
    const usd = usdValue('SOL', units ?? '0', decimals ?? 9, solPrice);
    return usd == null ? 'USD unavailable' : formatUsd(usd);
  };
  const balance = balances.data?.SOL;
  return <section className="sc-stats" aria-label="Key figures">
    <StatCard label="Transfers analyzed" value={snapshot ? String(snapshot.analyzed ?? snapshot.transfers.length) : '—'} usd="Included in this snapshot"/>
    <StatCard label="Total SOL in" value={sol ? `${formatUnits(sol.inUnits, sol.inDecimals)} SOL` : '—'} usd={sol ? solValue(sol.inUnits, sol.inDecimals) : 'USD unavailable'}/>
    <StatCard label="Total SOL out" value={sol ? `${formatUnits(sol.outUnits, sol.outDecimals)} SOL` : '—'} usd={sol ? solValue(sol.outUnits, sol.outDecimals) : 'USD unavailable'}/>
    <StatCard label="Current SOL balance" value={balance ? `${formatUnits(balance, 9)} SOL` : '—'} usd={balance ? solValue(balance, 9) : 'Unavailable'}/>
  </section>;
}