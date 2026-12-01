import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getInvestigationList } from '@/lib/investigations';
import { tiers } from '@/lib/solana-tiers';
import InvestigationHistoryItem from '@/components/trace/InvestigationHistoryItem';

const labels = { free: 'Free Preview', snapshot: tiers.snapshot.name, deep: tiers.deep.name, full: tiers.full.name };

export default function InvestigationHistory({ userId }) {
  const [tier, setTier] = useState('');
  const history = useInfiniteQuery({
    queryKey: ['investigation-history', userId, tier], initialPageParam: undefined,
    queryFn: ({ pageParam }) => getInvestigationList({ data: { cursor: pageParam, tier: tier || undefined } }),
    getNextPageParam: page => page.has_more ? page.next_cursor : undefined,
  });
  const items = history.data?.pages.flatMap(page => page.items) ?? [];
  const free = history.data?.pages[0]?.free;
  const nextExpiry = items.reduce((next, item) => Math.min(next, Date.parse(item.access_until)), Infinity);
  const { refetch } = history;
  useEffect(() => {
    if (!Number.isFinite(nextExpiry) || history.isError) return;
    let timer;
    function schedule() {
      const remaining = nextExpiry - Date.now();
      if (remaining <= 0) void refetch();
      else timer = setTimeout(schedule, Math.min(remaining + 100, 2147483647));
    }
    schedule();
    return () => clearTimeout(timer);
  }, [nextExpiry, refetch, history.isError]);
  return <section id="investigation-history" className="scroll-mt-24" aria-labelledby="investigation-history-title">
    <h2 id="investigation-history-title">Investigation history</h2>
    <p>Reopen a saved investigation to review its results or resume from the last saved page. Earlier preview entries show the wallet but don’t include saved results.</p>
    <label className="my-3 flex flex-wrap items-center gap-2 text-sm font-medium">
      Investigation tier
      <select className="rounded-md border bg-card px-3 py-2 text-foreground" value={tier} onChange={event => setTier(event.target.value)}>
        <option value="">All tiers</option>
        {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {history.isPending && <p role="status">Loading saved investigations…</p>}
    {history.isError && <p role="alert">Could not load investigation history. <button className="underline" type="button" onClick={() => refetch()}>Retry</button></p>}
    {history.isSuccess && !items.length && !free && <p>{tier ? `No ${labels[tier]} entries in your history.` : 'No investigations in your history yet.'}</p>}
    {(free || items.length > 0) && <ul className="space-y-2">
      {free && <InvestigationHistoryItem key={`free:${free.id}`} item={free} label={labels.free}/>}
      {items.map(item => <InvestigationHistoryItem key={item.id} item={item} label={labels[item.tier]}/>)}
    </ul>}
    {history.hasNextPage && <button type="button" className="mt-3 underline" disabled={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>{history.isFetchingNextPage ? 'Loading…' : 'Load more investigations'}</button>}
  </section>;
}