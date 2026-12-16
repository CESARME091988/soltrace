import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getInvestigation } from '@/lib/investigations';
import { decodeInvestigationPages } from '@/lib/investigation-journal';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import SavedInvestigation from '@/components/trace/SavedInvestigation';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';

export const Route = createFileRoute('/_authed/trace/$investigationId')({
  validateSearch: search => ({ start: search.start === true ? true : undefined }),
  head: () => soltracePageMeta('Saved investigation | SolTrace', 'Reopen a previously saved Solana wallet investigation.'),
  component: InvestigationPage,
});

async function load(id, signal) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const parts = [];
  let cursor, data;
  do {
    signal.throwIfAborted();
    data = await getInvestigation({ data: { id, cursor }, signal });
    if (!data) return null;
    parts.push(...data.page.items);
    cursor = data.page.has_more ? data.page.next_cursor : undefined;
  } while (cursor);
  return { investigation: data.investigation, pages: decodeInvestigationPages(parts) };
}

// The workstation boundary. No legacy document class wraps this route: the
// investigation frame owns its dimensions, and the printable report keeps the
// legacy presentation only inside its own document layer.
function InvestigationPage() {
  const { investigationId } = Route.useParams();
  const { start } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const saved = useQuery({ queryKey: ['saved-investigation', user.id, investigationId], queryFn: ({ signal }) => load(investigationId, signal), staleTime: Infinity, gcTime: 0, retry: false });
  return <div className="st-ws-route">
    {saved.isPending ? <section className="st-ws-route-note"><Link to="/trace" hash="investigation-history" className="underline">Back to investigation history</Link><p role="status">Loading saved investigation…</p></section>
      : saved.isError ? <section className="st-ws-route-note"><Link to="/trace" hash="investigation-history" className="underline">Back to investigation history</Link><p role="alert">Could not load the investigation. <button type="button" className="underline" onClick={() => saved.refetch()}>Retry</button></p></section>
      : !saved.data ? <section className="st-ws-route-note"><Link to="/trace" hash="investigation-history" className="underline">Back to investigation history</Link><p>This investigation is unavailable or its access window has ended.</p></section>
      : <SavedInvestigation key={investigationId} {...saved.data} userId={user.id} autoStart={start} onStart={() => navigate({ search: {}, replace: true })}/>}
  </div>;
}