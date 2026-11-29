import { createFileRoute } from '@tanstack/react-router';
import SharedInvestigations from '@/components/share/SharedInvestigations';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';

export const Route = createFileRoute('/_authed/shared-investigations/')({
  head: () => soltracePageMeta('Shared Investigations | SolTrace', 'Explore investigations published in SolTrace and find your shared snapshot links.'),
  component: SharedInvestigationsPage,
});

function SharedInvestigationsPage() {
  const { user } = Route.useRouteContext();
  return <main className="report rwrap lookup">
    <SharedInvestigations userId={user.id}/>
  </main>;
}