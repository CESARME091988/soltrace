import { Link } from '@tanstack/react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { listInvestigationShares } from '@/lib/share-server';
import { soltraceSiteUrl } from '@/lib/soltrace-page-meta';
import { utc } from '@/lib/trace-model';
import PublishedInvestigations from '@/components/share/PublishedInvestigations';

export default function SharedInvestigations({ userId }) {
  const shares = useInfiniteQuery({
    queryKey: ['shared-investigations', userId], initialPageParam: undefined,
    queryFn: ({ pageParam }) => listInvestigationShares({ data: { cursor: pageParam } }),
    getNextPageParam: page => page.has_more ? page.next_cursor : undefined,
  });
  const items = shares.data?.pages.flatMap(page => page.items) ?? [];
  const unique = [...new Map(items.map(item => [item.share_id, item])).values()];

  async function copy(id) {
    try {
      await navigator.clipboard.writeText(`${soltraceSiteUrl}/shared/${id}`);
      toast.success('Investigation link copied.');
    } catch {
      toast.error('Could not copy. Open the shared report and copy its address.');
    }
  }

  return <section id="shared-investigations" className="scroll-mt-24" aria-labelledby="shared-investigations-title">
    <h2 id="shared-investigations-title">Shared investigations</h2>
    <PublishedInvestigations userId={userId}/>
    <h3>Your public snapshot links</h3>
    <p>Anyone with one of these links can open its read-only snapshot, not your saved investigation.</p>
    {shares.isPending && <p role="status">Loading shared investigations…</p>}
    {shares.isError && <p role="alert">Could not load shared investigations. <button type="button" className="underline" onClick={() => shares.refetch()}>Retry</button></p>}
    {shares.isSuccess && !unique.length && <p>No shared investigations yet. Choose Share investigation on a trace report to create a link.</p>}
    {unique.length > 0 && <ul className="mt-3 space-y-2">{unique.map(item => <li key={item.share_id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-3">
      <div className="min-w-0">
        <div className="break-all font-mono text-sm">{item.wallet}</div>
        <p className="!m-0">Shared {utc(Date.parse(item.created_date) / 1000)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/shared/$shareId" params={{ shareId: item.share_id }} className="underline">Open shared report</Link>
        <button type="button" className="action" onClick={() => copy(item.share_id)}>Copy link</button>
      </div>
    </li>)}</ul>}
    {shares.hasNextPage && <button type="button" className="mt-3 underline" disabled={shares.isFetchingNextPage} onClick={() => shares.fetchNextPage()}>{shares.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
  </section>;
}