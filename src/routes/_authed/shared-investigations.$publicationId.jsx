import { createFileRoute, useRouter } from '@tanstack/react-router';
import { readPublishedInvestigation, readPublishedValue } from '@/lib/published-investigations';
import { decodeInvestigationPages } from '@/lib/investigation-journal';
import { replayInvestigation, traceSnapshot } from '@/lib/investigation-progress';
import { publishedInvestigationMeta } from '@/lib/soltrace-page-meta';
import PublishedRun from '@/components/trace/PublishedRun';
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
  pendingComponent: () => <Note><p role="status">Loading investigation…</p></Note>,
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
  // The pricing was computed from these same frozen pages, so the published
  // report shows the value modules a saved investigation shows. The trace is the
  // record, so a pricing read that cannot complete leaves those modules out
  // instead of hiding the published investigation.
  const priced = await readPublishedValue({ data: { id }, signal }).catch(() => null);
  return { investigation: data.investigation, view, priced };
}

// A published investigation opens in the same workstation as a saved one, with
// the same network, modules and TRACE panel. It is read-only: nothing here can
// capture, resume or change the record.
function PublishedInvestigationPage() {
  const { investigation, view, priced } = Route.useLoaderData() ?? {};
  if (!investigation) return <Note><p>This published investigation is unavailable.</p></Note>;
  return <div className="st-ws-route">
    <PublishedRun key={investigation.id} investigation={investigation} view={view} priced={priced}/>
  </div>;
}

function Note({ children }) {
  return <section className="st-ws-route-note">{children}</section>;
}

function PublicationError() {
  const router = useRouter();
  return <Note><p role="alert">Could not load the investigation. <button type="button" className="underline" onClick={() => router.invalidate()}>Retry</button></p></Note>;
}