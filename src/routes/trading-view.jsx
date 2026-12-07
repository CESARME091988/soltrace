import { createFileRoute } from '@tanstack/react-router';
import PageHeader from '@/components/app/PageHeader';
import TradingChart from '@/components/trading/TradingChart';
import { modules } from '@/components/app/modules';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

const module = modules.find(item => item.id === 'trading');

export const Route = createFileRoute('/trading-view')({
  head: () => soltracePageMeta(
    'SolTrace Trading View | Live TRACE market chart',
    'Live Solana market charts for the SolTrace pair, starting with DEXTools.',
    { path: '/trading-view' },
  ),
  component: TradingViewPage,
});

function TradingViewPage() {
  return <>
    <PageHeader
      module={module}
      title="SolTrace Trading View"
      subtitle="Live market charts for the SolTrace pair. DEXTools is the first data source in this view."
      breadcrumbs={[{ label: 'DEXTools' }]}
    />
    <div className="st-page-body">
      <TradingChart />
      <p className="st-footnote">Charts are served by DEXTools. Nothing here is investment advice.</p>
    </div>
  </>;
}