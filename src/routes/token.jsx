import { createFileRoute, Link } from '@tanstack/react-router';
import PageHeader from '@/components/app/PageHeader';
import TraceChart from '@/components/report/TraceChart';
import { modules } from '@/components/app/modules';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

const module = modules.find(item => item.id === 'token');
const PAIR_URL = 'https://www.dextools.io/app/solana/pair-explorer/4hN722cojwmgiFCfBjPH9BoN4tnTMbXe1HKH4EobTMjR';

const facts = [
  ['Network', 'Solana'],
  ['Name', 'SOLTRACE'],
  ['Symbol', 'TRACE'],
  ['Supply', '1,000,000,000 fixed'],
  ['Transfer tax', '0%'],
];

export const Route = createFileRoute('/token')({
  head: () => soltracePageMeta('$TRACE token | SolTrace', 'The SolTrace token overview, live DEXTools chart, contract and metadata links, and the published roadmap.', { path: '/token' }),
  component: TokenPage,
});

function TokenPage() {
  return <>
    <PageHeader
      module={module}
      title="$TRACE token"
      subtitle="Token information is kept separate from forensic evidence. Wallet tracing and full investigations stay free and never require holding the token."
      breadcrumbs={[{ label: 'Overview' }]}
      actions={<a href={PAIR_URL} target="_blank" rel="noreferrer" className="st-btn-primary">Open in DEXTools</a>}
    />

    <div className="st-page-body">
      <dl className="st-stat-row">
        {facts.map(([label, value]) => <div key={label} className="st-stat">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>)}
      </dl>

      <section id="chart" className="st-panel">
        <h2>Live market chart</h2>
        <p>Live price action for the configured Solana pair, served by DEXTools.</p>
        <TraceChart />
      </section>

      <section id="contract" className="st-panel">
        <h2>Contract and official links</h2>
        <p>SolTrace does not republish a mint address in this interface. Verify the token against the official DEXTools pair and the published metadata before trading.</p>
        <ul className="st-link-row">
          <li><a href="/trace-token.json" className="st-btn-quiet">Token metadata JSON</a></li>
          <li><a href="/trace-token.png" className="st-btn-quiet">Token logo (PNG)</a></li>
          <li><a href={PAIR_URL} target="_blank" rel="noreferrer" className="st-btn-quiet">DEXTools pair</a></li>
          <li><Link to="/token-roadmap" className="st-btn-quiet">Token roadmap</Link></li>
        </ul>
      </section>

      <section className="st-panel">
        <h2>Roadmap</h2>
        <p>Free investigations are live. Coin payments, holder discounts and holder features are planned and not launched. No launch date has been announced.</p>
        <Link to="/token-roadmap" className="st-btn-quiet">Read the full token roadmap</Link>
      </section>

      <p className="st-footnote">Nothing on this page is investment advice. Token figures come from the token's published metadata, not from live market data.</p>
    </div>
  </>;
}