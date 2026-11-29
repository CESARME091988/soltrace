import { useInfiniteQuery } from '@tanstack/react-query';
import { listSolanaPayments } from '@/lib/solana-checkout';
import { tiers } from '@/lib/solana-tiers';
const dates = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

export default function PaymentHistory({ userId, onSelect }) {
  const history = useInfiniteQuery({ queryKey: ['solana-payments', userId], initialPageParam: undefined,
    queryFn: ({ pageParam }) => listSolanaPayments({ data: { cursor: pageParam } }), getNextPageParam: page => page.next_cursor ?? undefined });
  const rows = history.data?.pages.flatMap(page => page.items) ?? [];
  return <section aria-label="Payment history"><h2>Payment history</h2>
    {history.isPending ? <p>Loading payment history…</p> : history.isError ? <><p role="alert">Payment history could not be loaded.</p><button type="button" className="action" onClick={() => history.refetch()}>Try again</button></> : rows.length === 0 ? <p>No payments yet.</p> :
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Tier</th><th>Status</th><th>Access until (UTC)</th><th>Transaction</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id} className="border-t"><td className="p-2">{tiers[row.tier].name}</td><td className="p-2 capitalize">{row.status}</td><td className="p-2">{row.access_until ? dates.format(new Date(row.access_until)) : 'Not active'}</td><td className="p-2">{row.signature ? <a className="font-mono" href={'https://solscan.io/tx/' + encodeURIComponent(row.signature)} target="_blank" rel="noreferrer">{row.signature.slice(0, 10)}…</a> : row.status === 'pending' ? <button className="text-primary underline" type="button" onClick={() => onSelect(row)}>View payment</button> : 'None'}</td></tr>)}
      </tbody></table></div>}
    {history.hasNextPage && <button type="button" className="action mt-3" disabled={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>{history.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
  </section>;
}