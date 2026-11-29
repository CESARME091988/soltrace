import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { readPublishedInvestigation } from '@/lib/published-investigations';
import { decodeInvestigationPages } from '@/lib/investigation-journal';
import { replayInvestigation, traceSnapshot } from '@/lib/investigation-progress';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import { tiers } from '@/lib/solana-tiers';
import TraceReport from '@/components/trace/TraceReport';
import InvestigatorByline from '@/components/share/InvestigatorByline';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';

export const Route = createFileRoute('/_authed/shared-investigations/$publicationId')({
  head: () => soltracePageMeta('Published investigation | SolTrace', 'Explore an investigation published by a SolTrace user.'),
  component: PublishedInvestigationPage,
});

async function load(id, signal) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const parts = [];
  let cursor, data;
  do {
    signal.throwIfAborted();
    data = await readPublishedInvestigation({ data: { id, cursor }, signal });
    if (!data) return null;
    parts.push(...data.page.items);
    cursor = data.page.has_more ? data.page.next_cursor : undefined;
  } while (cursor);
  const view = traceSnapshot(replayInvestigation(data.investigation, decodeInvestigationPages(parts)));
  if (view.pages !== data.investigation.page_count) throw new Error('Published history is incomplete.');
  return { investigation: data.investigation, view };
}

function PublishedInvestigationPage() {
  const { publicationId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const query = useQuery({ queryKey: ['published-investigation', user.id, publicationId], queryFn: ({ signal }) => load(publicationId, signal), staleTime: Infinity, gcTime: 0, retry: false });
  const { investigation, view } = query.data ?? {};
  return <main className="report rwrap lookup tracer">
    <Link to="/shared-investigations" className="underline">Back to shared investigations</Link>
    <h1 className="text-3xl font-semibold">Published investigation</h1>
    {query.isPending ? <p role="status">Loading investigation…</p> : query.isError ? <p role="alert">Could not load the investigation. <button type="button" className="underline" onClick={() => query.refetch()}>Retry</button></p> : !investigation ? <p>This published investigation is unavailable.</p> : <>
      <InvestigatorByline alias={investigation.published_alias} avatarId={investigation.published_avatar}/>
      <p className="break-all font-mono">{investigation.wallet}</p>
      <p>Explore the results collected at publication. This report is read-only and does not update automatically.</p>
      <TraceReport view={view} tier={investigation.tier} pdfAllowed={investigation.tier === 'full'} graphAllowed={tiers[investigation.tier].maxDepth > 1} readOnly/>
    </>}
  </main>;
}