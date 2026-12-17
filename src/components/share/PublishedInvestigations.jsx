import { Link } from '@tanstack/react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { listPublishedInvestigations } from '@/lib/published-investigations';
import { tiers } from '@/lib/solana-tiers';
import { utc } from '@/lib/trace-model';
import InvestigatorByline from '@/components/share/InvestigatorByline';
import ApplyPublishedProfile from '@/components/share/ApplyPublishedProfile';

export default function PublishedInvestigations({ userId }) {
  const feed = useInfiniteQuery({
    queryKey: ['published-investigations', userId], initialPageParam: undefined,
    queryFn: ({ pageParam }) => listPublishedInvestigations({ data: { cursor: pageParam } }),
    getNextPageParam: page => page.has_more ? page.next_cursor : undefined,
  });
  const items = feed.data?.pages.flatMap(page => page.items) ?? [];
  return <div className="mt-4" aria-labelledby="published-in-app-title">
    <h3 id="published-in-app-title">Published in SolTrace</h3>
    <p>Explore investigations that other SolTrace users chose to make public in the app.</p>
    {feed.isPending && <p role="status">Loading published investigations…</p>}
    {feed.isError && <p role="alert">Could not load published investigations. <button type="button" className="underline" onClick={() => feed.refetch()}>Retry</button></p>}
    {feed.isSuccess && !items.length && <p>No investigations have been published in the app yet.</p>}
    {!!items.length && <ul className="mt-3 space-y-2">{items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-3">
      <div className="min-w-0">
        <InvestigatorByline alias={item.published_alias} avatarId={item.published_avatar}/>
        {item.name && <p className="!m-0 font-semibold">{item.name}</p>}
        <div className="break-all font-mono text-sm">{item.wallet}</div>
        <p className="!m-0">{tiers[item.tier].name} · Published {utc(Date.parse(item.created_date) / 1000)}</p>
        {item.canApplyProfile && <ApplyPublishedProfile publicationId={item.id}/>}
      </div>
      <Link className="action" to="/shared-investigations/$publicationId" params={{ publicationId: item.id }}>Explore investigation</Link>
    </li>)}</ul>}
    {feed.hasNextPage && <button type="button" className="mt-3 underline" disabled={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()}>{feed.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
  </div>;
}