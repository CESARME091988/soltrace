import { walletBalanceAmounts, walletBalanceTime } from '@/lib/wallet-balance-format';

export default function WalletBalances({ query }) {
  const balances = query.data;
  return <div role="group" aria-label="Current wallet balances" className="my-4 rounded-md border bg-card p-4">
    <small>CURRENT WALLET BALANCES · SOLANA MAINNET</small>
    {balances ? <>
      <ul className="my-2 grid grid-cols-1 gap-2 font-mono text-sm sm:grid-cols-3">
        {walletBalanceAmounts(balances).map(value => <li key={value} className="rounded border bg-background px-3 py-2 break-words">{value}</li>)}
      </ul>
      <p>Checked <time dateTime={balances.checkedAt}>{walletBalanceTime(balances)}</time>. These balances are separate from historical transfers.</p>
    </> : query.isError ? <p role="status">Balances unavailable. <button type="button" className="text-primary underline" onClick={() => query.refetch()}>Try again</button></p> : <p role="status">Checking current balances…</p>}
  </div>;
}