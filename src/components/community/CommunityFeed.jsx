import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listCommunityMessages } from '@/lib/community';
import CommunityMessage from '@/components/community/CommunityMessage';
import CommunityComposer from '@/components/community/CommunityComposer';

export default function CommunityFeed() {
  const [thread, setThread] = useState(null);
  const list = useServerFn(listCommunityMessages);
  const query = useInfiniteQuery({
    queryKey: ['community', thread?.id ?? null],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) => list({ data: { threadId: thread?.id, cursor: pageParam } }),
    getNextPageParam: page => page.cursor,
  });
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  const missing = query.data?.pages[0]?.threadMissing;

  return <>
    <div className="flex items-center justify-between gap-2">
      {thread ? <Button variant="ghost" size="sm" onClick={() => setThread(null)}><ArrowLeft aria-hidden="true" /> All posts</Button>
        : <h3 className="text-sm font-semibold">Community posts</h3>}
      <Button variant="ghost" size="icon" aria-label="Refresh conversation" title="Refresh" disabled={query.isFetching} onClick={() => query.refetch()}><RefreshCw aria-hidden="true" /></Button>
    </div>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-1" role="region" aria-label={thread ? 'Replies' : 'Community posts'} tabIndex={0} key={thread?.id ?? 'board'}>
      {thread && !missing && <CommunityMessage message={thread} />}
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading {thread ? 'replies' : 'posts'}…</p>}
      {query.isError && <p role="alert" className="text-sm text-muted-foreground">Couldn’t load {thread ? 'replies' : 'posts'}. Use Refresh to try again.</p>}
      {missing && <p className="text-sm text-muted-foreground">This conversation is no longer available.</p>}
      {query.isSuccess && !missing && !items.length && <p className="text-sm text-muted-foreground">{thread ? 'No replies yet. Start the conversation.' : 'No posts yet. Be the first to share something.'}</p>}
      {items.map(message => <CommunityMessage key={message.id} message={message} onOpen={thread ? undefined : setThread} />)}
      {query.hasNextPage && <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? 'Loading…' : thread ? 'Older replies' : 'Older posts'}</Button>}
    </div>
    {!missing && <CommunityComposer key={thread?.id ?? 'new'} threadId={thread?.id} onPosted={() => query.refetch()} />}
  </>;
}