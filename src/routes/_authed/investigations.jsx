import { createFileRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import PageHeader from '@/components/app/PageHeader';
import InvestigationHistory from '@/components/trace/InvestigationHistory';
import { modules } from '@/components/app/modules';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';

const module = modules.find(item => item.id === 'investigations');

export const Route = createFileRoute('/_authed/investigations')({
  head: () => soltracePageMeta('My investigations | SolTrace', 'Reopen a saved Solana investigation, resume from the last saved page, or review your shared and published work.'),
  component: InvestigationsPage,
});

function InvestigationsPage() {
  const { user } = Route.useRouteContext();
  return <>
    <PageHeader
      module={module}
      title="My investigations"
      subtitle="Saved investigations are private and resumable: every retrieved page is stored, so you can reopen a case and continue without restarting the trace."
      breadcrumbs={[{ label: 'Saved investigations' }]}
      actions={<>
        <Link to="/trace" className="st-btn-primary"><Plus size={15} aria-hidden="true" /> New investigation</Link>
        <Link to="/shared-investigations" className="st-btn-quiet">Discover published</Link>
      </>}
    />
    <div className="st-page-body">
      <div className="st-panel">
        <InvestigationHistory userId={user.id} />
      </div>
      <div className="st-panel">
        <h2>Shared and published</h2>
        <p>Public snapshot links and investigations published inside SolTrace live in the Discover module. Private saved investigations never appear there unless you publish them.</p>
        <div className="st-link-row">
          <Link to="/shared-investigations" className="st-btn-quiet">Published investigations</Link>
          <Link to="/intelligence" className="st-btn-quiet">Open intelligence</Link>
        </div>
      </div>
    </div>
  </>;
}