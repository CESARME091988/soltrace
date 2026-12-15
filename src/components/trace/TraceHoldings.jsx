import { walletBalanceAmounts } from '@/lib/wallet-balance-format';
import { timeText } from '@/lib/trace-time';

const empty = value => /^0(?:\.0+)? /.test(value);

export default function TraceHoldings({ query, zone = 'utc' }) {
  const balances = query.data;
  if (query.isPending) return <p className="doc-line" role="status">Checking current balances…</p>;
  const values = balances ? walletBalanceAmounts(balances) : [];
  if (!balances || values.every(empty)) return <p className="doc-line">
    No balances in this trace.
    {query.isError && <> <button type="button" className="doc-link" onClick={() => query.refetch()}>Try again</button></>}
  </p>;
  return <div className="doc-figures-row">
    {values.map(value => {
      const [amount, symbol] = value.split(' ');
      return <div key={symbol}><small>{symbol}</small><strong>{amount}</strong></div>;
    })}
    <p className="doc-figure-note">Checked <time dateTime={balances.checkedAt}>{timeText(Date.parse(balances.checkedAt) / 1000, zone)}</time>. Current balances, separate from the transfers below.</p>
  </div>;
}