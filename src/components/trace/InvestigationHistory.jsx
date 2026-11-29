import { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getInvestigationList } from '@/lib/investigations';
import { tiers } from '@/lib/solana-tiers';
import { traceDepthLabel, utc } from '@/lib/trace-model';

export default function InvestigationHistory({ userId }) {
  const history = useInfiniteQuery({
    queryKey: ['investigation-history', userId], initialPageParam: undefined,
    queryFn: ({ pageParam }) => getInvestigationList({ data: { cursor: pageParam } }),
    getNextPageParam: page => page.has_more ? page.next_cursor : undefined,
  });
  const items = history.data?.pages.flatMap(page => page.items) ?? [];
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
    <p>Reopen a saved trace until the pass used to start it expires.</p>
    {history.isPending && <p role="status">Loading saved investigations…</p>}
    {history.isError && <p role="alert">Could not load investigation history. <button className="underline" type="button" onClick={() => refetch()}>Retry</button></p>}
    {history.isSuccess && !items.length && <p>No active saved investigations yet.</p>}
    {items.length > 0 && <ul className="space-y-2">{items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-3">
      <div className="min-w-0">
        <div className="break-all font-mono text-sm">{item.wallet}</div>
        <p className="!m-0 text-sm text-muted-foreground">{tiers[item.tier].name} · {traceDepthLabel(item.depth === 'unlimited' ? 'unlimited' : Number(item.depth))} · Started {utc(Date.parse(item.created_date) / 1000)} · Available until {utc(Date.parse(item.access_until) / 1000)}</p>
      </div>
      <Link className="action" to="/trace/$investigationId" params={{ investigationId: item.id }}>Open investigation</Link>
    </li>)}</ul>}
    {history.hasNextPage && <button type="button" className="mt-3 underline" disabled={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>{history.isFetchingNextPage ? 'Loading…' : 'Load more investigations'}</button>}
  </section>;
}