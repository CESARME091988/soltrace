import { createFileRoute, Link } from '@tanstack/react-router';
import PageHeader from '@/components/app/PageHeader';
import InvestigationHistory from '@/components/trace/InvestigationHistory';
import { modules } from '@/components/app/modules';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';

const module = modules.find(item => item.id === 'intelligence');

export const Route = createFileRoute('/_authed/intelligence')({
  head: () => soltracePageMeta('Intelligence | SolTrace', 'Open a saved Solana investigation to review its holdings, timeline, counterparty network, transfers, bridge activity and evidence.'),
  component: IntelligencePage,
});

function IntelligencePage() {
  const { user } = Route.useRouteContext();
  return <>
    <PageHeader
      module={module}
      title="Intelligence"
      subtitle="Analytical views run on an existing investigation. Choose a saved case below to open its overview, holdings, timeline, counterparty network, transfers, bridges, memecoin activity and evidence."
      breadcrumbs={[{ label: 'Overview' }]}
      actions={<Link to="/trace" className="st-btn-primary">Start investigation</Link>}
    />
    <div className="st-page-body">
      <div className="st-panel">
        <h2>Select an investigation</h2>
        <p>Each investigation keeps its retrieved pages, so opening it never triggers a new Helius crawl. Sections share the same transaction set and stay synchronized.</p>
        <InvestigationHistory userId={user.id} />
      </div>
    </div>
  </>;
}