import { createFileRoute } from '@tanstack/react-router';
import DocBand from '@/components/workspace/DocBand';
import DocIdentity from '@/components/workspace/DocIdentity';
import DocEvidence from '@/components/workspace/DocEvidence';
import WlfiMarkets from '@/components/wlfi/WlfiMarkets';
import WlfiObject, { wlfiMint } from '@/components/wlfi/WlfiObject';
import WlfiTimeline from '@/components/wlfi/WlfiTimeline';
import WlfiMap from '@/components/wlfi/WlfiMap';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';
import '@/components/nav/scenes.css';
import '@/components/wlfi/wlfi.css';

const sources = [
  'Figures are from public reporting on 28–29 November 2026, not live balances.',
  'The Solana WLFI mint is not the Ethereum token and not the treasury.',
  'An association is not ownership. Accusations are not findings.',
];

export const Route = createFileRoute('/wlfi')({
  head: () => soltracePageMeta('Case file 002. WLFI on Solana. | SolTrace', 'The WLFI mint on Solana, the Ethereum market, and what public records show about the Strategic Reserve ETH sale.'),
  component: WlfiCase,
});

function WlfiCase() {
  return <div className="investigation-document">
    <DocIdentity title="WLFI on Solana · case file 002" address={wlfiMint} chain="Solana mint" label="WLFI SPL mint"
      figures={['About 774.2 million WLFI supply', 'Opened 1 Sep 2025']}
      note="This is a mint, not a wallet or the treasury."/>
    <DocBand id="holdings" index="01" title="Holdings" note="Reported value of the Solana mint against the Ethereum WLFI market.">
      <div className="doc-body"><WlfiMarkets/><WlfiObject/></div>
    </DocBand>
    <DocBand id="history" index="02" title="History" note="Public reporting on 28–29 November 2026.">
      <div className="doc-body"><WlfiTimeline/></div>
    </DocBand>
    <DocBand id="counterparties" index="03" title="Counterparties" note="Relationships only. Select a node to open its band.">
      <div className="doc-graph"><WlfiMap/></div>
    </DocBand>
    <DocBand id="transfers" index="04" title="Transfers" note="What the public record does and does not show.">
      <div className="doc-body">
        <p className="doc-line">No Solana transfer of the ether-sale proceeds is on this mint.</p>
        <p className="doc-line">Nothing public shows the Solana mint received those proceeds. That is the open trace.</p>
      </div>
    </DocBand>
    <DocEvidence sources={sources}/>
  </div>;
}