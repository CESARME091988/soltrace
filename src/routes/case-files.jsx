import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import PageHeader from '@/components/app/PageHeader';
import { modules } from '@/components/app/modules';
import { cases } from '@/components/workspace/tree-data';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

const descriptions = {
  '001': 'Breach timeline, cross-chain fund flows, Solana transfers and recovery status. Reported figures are estimates from the supplied case brief.',
  '002': 'The Solana mint against the Ethereum market, then the open Solana trace. A mint is not a wallet and not the treasury.',
};

const module = modules.find(item => item.id === 'case-files');

export const Route = createFileRoute('/case-files')({
  head: () => soltracePageMeta('Case files | SolTrace', 'Annotated Solana investigations: the October 2026 Binance breach and the WLFI Solana mint.', { path: '/case-files' }),
  component: CaseFilesPage,
});

function CaseFilesPage() {
  return <>
    <PageHeader
      module={module}
      title="Case files"
      subtitle="Annotated dossiers built from public reporting and finalized Solana transactions. Each dossier separates observation from interpretation and links every transfer to its explorer record."
      breadcrumbs={[{ label: 'Directory' }]}
    />
    <div className="st-page-body">
      <div className="st-explore">
        {cases.map(item => <Link key={item.id} to={item.to} className="st-card">
          <span className="st-card-tag">Case {item.id} · {item.meta} · Solana</span>
          <strong>{item.name}</strong>
          <p>{descriptions[item.id]}</p>
          <span className="st-card-cta">Open dossier <ArrowUpRight size={12} aria-hidden="true" /></span>
        </Link>)}
      </div>
      <p className="st-footnote">An association in a transaction does not establish ownership. Reported case amounts are not live balances.</p>
    </div>
  </>;
}