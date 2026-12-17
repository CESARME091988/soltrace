import { useMemo } from 'react';
import { compactUsd, countText } from '@/lib/money-figure';
import { netOf, netDirection, netMagnitude } from '@/lib/net-direction';
import { shortAddress } from '@/lib/value-moved-analytics';
import TokenMix from '@/components/trace/TokenMix';

const quantity = value => (Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 6 });

// Assets, kept separate by canonical mint: quantities in their own units, value
// in historical USD, and the pricing coverage of each asset.
export default function AssetsView({ legs, wallet, analytics }) {
  const assets = useMemo(() => {
    const byMint = new Map();
    for (const leg of legs ?? []) {
      const key = leg.mint || leg.symbol || 'unknown';
      const entry = byMint.get(key) ?? {
        mint: leg.mint ?? '', symbol: leg.symbol || shortAddress(leg.mint || 'unknown'),
        received: 0, sent: 0, receivedUsd: 0, sentUsd: 0, pricedLegs: 0, unpricedLegs: 0,
      };
      const amount = Number(leg.amount) || 0;
      // Only the subject's own movements are counted: a self-transfer moves no
      // value between parties, and a third-party leg is not the subject's money.
      const inbound = leg.to === wallet && leg.from !== wallet;
      const outbound = leg.from === wallet && leg.to !== wallet;
      if (inbound) { entry.received += amount; if (leg.priced && leg.usd != null) entry.receivedUsd += leg.usd; }
      if (outbound) { entry.sent += amount; if (leg.priced && leg.usd != null) entry.sentUsd += leg.usd; }
      if (inbound || outbound) {
        if (leg.priced && leg.usd != null) entry.pricedLegs += 1; else entry.unpricedLegs += 1;
      }
      byMint.set(key, entry);
    }
    return [...byMint.values()]
      .map(entry => ({ ...entry, net: netOf(entry.receivedUsd, entry.sentUsd) }))
      .sort((a, b) => (b.receivedUsd + b.sentUsd) - (a.receivedUsd + a.sentUsd));
  }, [legs, wallet]);

  if (!assets.length) return <p className="fd-empty">No asset movement is stored for this investigation.</p>;

  return <div className="fd">
    {analytics && <div className="fd-panel"><TokenMix analytics={analytics}/></div>}
    <div className="fd-panel" style={{ overflowX: 'auto' }}>
      <table className="fd-assets">
        <thead>
          <tr>
            <th>Asset</th><th>Received</th><th>Sent</th>
            <th>Received USD</th><th>Sent USD</th><th>Net</th><th>Coverage</th>
          </tr>
        </thead>
        <tbody>
          {assets.map(asset => <tr key={asset.mint || asset.symbol}>
            <td><b>{asset.symbol}</b>{asset.mint && <><br/><code>{shortAddress(asset.mint)}</code></>}</td>
            <td>{quantity(asset.received)}</td>
            <td>{quantity(asset.sent)}</td>
            <td>{asset.receivedUsd > 0 ? compactUsd(asset.receivedUsd) : '\u2014'}</td>
            <td>{asset.sentUsd > 0 ? compactUsd(asset.sentUsd) : '\u2014'}</td>
            <td title={`${netDirection(asset.net).label} \u00b7 outflow minus inflow`}>{asset.pricedLegs
              ? `${netDirection(asset.net).label} ${netMagnitude(asset.net)}`
              : '\u2014'}</td>
            <td>{countText(asset.pricedLegs)}/{countText(asset.pricedLegs + asset.unpricedLegs)}</td>
          </tr>)}
        </tbody>
      </table>
      <p className="fd-empty">Quantities are counted in each asset's own units and never summed across assets. A dollar figure is a historical price point at the moment each leg moved.</p>
    </div>
  </div>;
}