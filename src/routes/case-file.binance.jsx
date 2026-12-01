import { createFileRoute } from '@tanstack/react-router';
import DocBand from '@/components/workspace/DocBand';
import DocIdentity from '@/components/workspace/DocIdentity';
import DocEvidence from '@/components/workspace/DocEvidence';
import DocTransfers from '@/components/workspace/DocTransfers';
import ShareReport from '@/components/share/ShareReport';
import ChainScene from '@/components/report/ChainScene';
import Timeline from '@/components/report/Timeline';
import RecoveryScene from '@/components/report/RecoveryScene';
import DeepDive from '@/components/report/DeepDive';
import TraceSceneLink from '@/components/report/TraceSceneLink';
import { alertUrl, wallet } from '@/components/report/data';
import { caseSolanaTransactions } from '@/lib/case-solana-transactions';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';
import '@/components/nav/scenes.css';
import '@/components/report/final-scenes.css';

const path = '/case-file/binance';

export const Route = createFileRoute('/case-file/binance')({
  head: () => soltracePageMeta('Binance breach: case file 001 | SolTrace', 'An annotated report on the October 2026 Binance breach, with a timeline, network estimates and Solana fund flows.', { path }),
  component: BinanceCase,
});

const transfers = caseSolanaTransactions.map(tx => ({
  key: tx.id,
  signature: tx.signature,
  direction: tx.to === wallet ? 'in' : 'out',
  time: Date.parse(tx.time) / 1000,
  from: tx.from,
  to: tx.to,
  token: 'SOL',
  units: tx.lamports,
  decimals: 9,
}));

const sources = [
  'Amounts and flows are estimates from the supplied case brief, not independently verified live balances.',
  'The six Solana signatures listed were checked as finalized mainnet transactions; the detour wallet is a separate downstream branch.',
  'An association does not establish ownership.',
];

function BinanceCase() {
  return <div className="investigation-document">
    <DocIdentity title="Binance breach · case file 001" address={wallet} chain="Solana" label="Listed wallet"
      figures={['970,521 SOL reported', '$2.35B still moving', '$2.85B frozen']}
      note="Reported November 29 snapshot, not a live balance."
      actions={<ShareReport caseNode={null}/>}/>
    <DocBand id="holdings" index="01" title="Holdings" note="Reported chain exposure from the case brief.">
      <div className="doc-body"><ChainScene/></div>
    </DocBand>
    <DocBand id="history" index="02" title="History" note="Reported incident timeline, 29 October 2026 UTC, and the recovery status since.">
      <div className="doc-body"><Timeline/><RecoveryScene/></div>
    </DocBand>
    <DocBand id="counterparties" index="03" title="Counterparties" note="Reported Solana fund flow. Select a node or route to inspect the evidence behind it.">
      <DeepDive mode="flow"/>
    </DocBand>
    <DocBand id="transfers" index="04" title="Transfers" note="Finalized Solana transfers in this case. In shows the five hot-wallet transfers; Out shows the later detour transfer.">
      <div className="doc-body"><DocTransfers rows={transfers} defaults={{ in: true, out: false }}/></div>
    </DocBand>
    <DocEvidence sources={sources}>
      <TraceSceneLink/>
      <p><a href={alertUrl} target="_blank" rel="noreferrer">FBI alert · October 31, 2026 ↗</a></p>
    </DocEvidence>
  </div>;
}