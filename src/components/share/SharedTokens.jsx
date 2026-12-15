import { formatUnits } from '@/components/Amount';
import { formatUsd, usdValue } from '@/lib/trace-insights';
import { tokenName } from '@/lib/trace-model';

// Tokens by symbol, with both directions side by side. A stablecoin is worth a
// dollar per token and SOL uses the current price, so those rows carry a USD
// figure; a token with no price shows a dash rather than a guess.
export default function SharedTokens({ tokens, solPrice }) {
  const rows = tokens
    .map(token => {
      const inUsd = usdValue(token.token, token.inUnits, token.inDecimals, solPrice);
      const outUsd = usdValue(token.token, token.outUnits, token.outDecimals, solPrice);
      return { ...token, usd: inUsd == null && outUsd == null ? null : (inUsd ?? 0) + (outUsd ?? 0) };
    })
    .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || tokenName(a.token).localeCompare(tokenName(b.token), 'en'));
  return <section className="sc-section">
    <h2>Tokens</h2>
    <div className="sc-table-wrap">
      <table className="sc-table">
        <caption className="sr-only">Token totals in and out</caption>
        <thead><tr><th scope="col">Token</th><th scope="col">In</th><th scope="col">Out</th><th scope="col">USD</th></tr></thead>
        <tbody>
          {rows.map(row => <tr key={row.token}>
            <th scope="row" className="mono" title={row.token}>{tokenName(row.token)}</th>
            <td className="mono">{formatUnits(row.inUnits, row.inDecimals)}</td>
            <td className="mono">{formatUnits(row.outUnits, row.outDecimals)}</td>
            <td className="mono">{formatUsd(row.usd)}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}