import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { readPublishedInvestigation } from '@/lib/published-investigations';
import { decodeInvestigationPages } from '@/lib/investigation-journal';
import { replayInvestigation, traceSnapshot } from '@/lib/investigation-progress';
import { publishedInvestigationMeta } from '@/lib/soltrace-page-meta';
import { tiers } from '@/lib/solana-tiers';
import TraceReport from '@/components/trace/TraceReport';
import InvestigatorByline from '@/components/share/InvestigatorByline';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';

export const Route = createFileRoute('/_authed/shared-investigations/$publicationId')({
  loader: ({ params, abortController }) => load(params.publicationId, abortController.signal),
  // A published report never changes, so reopening it in the same session reads
  // the assembled copy the router already holds instead of fetching it again.
  staleTime: 10 * 60 * 1000,
  head: ({ loaderData, params }) => publishedInvestigationMeta(loaderData, params.publicationId),
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <PublicationFrame><p role="status">Loading investigation…</p></PublicationFrame>,
  errorComponent: PublicationError,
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
  const { investigation, view } = Route.useLoaderData() ?? {};
  return <PublicationFrame>
    {!investigation ? <p>This published investigation is unavailable.</p> : <>
      <InvestigatorByline alias={investigation.published_alias} avatarId={investigation.published_avatar}/>
      <p className="break-all font-mono">{investigation.wallet}</p>
      <p>Explore the results collected at publication. This report is read-only and does not update automatically.</p>
      <TraceReport view={view} tier={investigation.tier} pdfAllowed={investigation.tier === 'full'} graphAllowed={tiers[investigation.tier].maxDepth > 1} readOnly/>
    </>}
  </PublicationFrame>;
}

function PublicationFrame({ children }) {
  return <main className="report rwrap lookup tracer">
    <Link to="/shared-investigations" className="underline">Back to shared investigations</Link>
    <h1 className="text-3xl font-semibold">Published investigation</h1>
    {children}
  </main>;
}

function PublicationError() {
  const router = useRouter();
  return <PublicationFrame><p role="alert">Could not load the investigation. <button type="button" className="underline" onClick={() => router.invalidate()}>Retry</button></p></PublicationFrame>;
}