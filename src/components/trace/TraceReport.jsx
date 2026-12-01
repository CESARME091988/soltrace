import { useMemo, useState } from 'react';
import { traceFindings } from '@/lib/trace-findings';
import ShareReport from '@/components/share/ShareReport';
import TracePdfDownload from '@/components/trace/TracePdfDownload';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import { dailyTransfers } from '@/lib/trace-daily';
import { traceDepthLabel } from '@/lib/trace-model';
import DocBand from '@/components/workspace/DocBand';
import DocIdentity from '@/components/workspace/DocIdentity';
import DocEvidence from '@/components/workspace/DocEvidence';
import TraceHoldings from '@/components/trace/TraceHoldings';
import TraceHistory from '@/components/trace/TraceHistory';
import TraceCounterparties from '@/components/trace/TraceCounterparties';
import TraceTransfers from '@/components/trace/TraceTransfers';

const sources = [
  'Finalized Solana transactions read through Helius. Nothing beyond the retrieved pages is inferred.',
  'Current balances are read from Solana mainnet at the time shown in Holdings and are separate from historical transfers.',
  'An association in a transaction does not establish ownership of a wallet.',
];

export default function TraceReport(props) {
  return <TraceReportContent key={props.view.root} {...props}/>;
}

function TraceReportContent({ reportRef, view, busy, wait, onResume, onTrace, canResume, pdfAllowed, tier, investigationId, readOnly }) {
  const balances = useWalletBalances({ wallet: view.root });
  const findings = useMemo(() => traceFindings(view), [view]);
  const days = useMemo(() => dailyTransfers(view.rows), [view.rows]);
  const [peer, setPeer] = useState(null);
  const [filament, setFilament] = useState(null);
  const partial = view.remaining > 0;
  const pickAddress = address => { setPeer(current => current === address ? null : address); setFilament(null); };
  const pickFilament = id => setFilament(current => current === id ? null : id);
  const clear = () => { setPeer(null); setFilament(null); };
  const sections = [
    { id: 'holdings', title: 'Holdings', note: 'Current Solana balances for the searched wallet.', body: <div className="doc-body"><TraceHoldings query={balances}/></div> },
    ...(days.length ? [{ id: 'history', title: 'History', note: 'Finalized transfers per day, UTC.', body: <div className="doc-body"><TraceHistory days={days}/></div> }] : []),
    ...(view.rows.length ? [{ id: 'counterparties', title: 'Counterparties', note: 'Searched wallet at the center, direct counterparties in the first ring. Green filaments are inflows, red are outflows.', body: <TraceCounterparties view={view} peers={findings.peers} address={peer} filament={filament} onAddress={pickAddress} onFilament={pickFilament}/> }] : []),
    { id: 'transfers', title: 'Transfers', note: 'Select a row to mark its filament; select a soma to filter the table to that address.', body: <div className="doc-body">
      <TraceTransfers peers={findings.peers} address={peer} filament={filament} onFilament={pickFilament} onTrace={onTrace} onClear={clear}/>
      {partial && !busy && !readOnly && <div className="trace-meter">
        <p>Review these results before deciding whether to fetch more pages.</p>
        <button className="action" type="button" disabled={wait || !canResume} onClick={onResume}>{wait ? 'Waiting for rate limit…' : 'Continue trace'}</button>
      </div>}
    </div> },
  ];
  return <section ref={reportRef} id="trace-report" tabIndex={-1} className="investigation-document" aria-label="Trace document">
    <DocIdentity title={partial ? 'Wallet trace · partial' : 'Wallet trace'} address={view.root} chain="Solana" label="No label"
      figures={[`${view.pages} ${view.pages === 1 ? 'page' : 'pages'}`, `${view.rows.length} transactions`, traceDepthLabel(view.depth)]}
      note={partial ? 'Partial results: every band below reflects the pages retrieved so far.' : null}
      actions={<>
        {!readOnly && <ShareReport key={view.root} view={view} tier={tier} investigationId={investigationId} busy={busy}/>}
        {pdfAllowed && !busy && view.rows.length > 0 && <TracePdfDownload key={view.root} view={view} balances={balances.data} checkingBalances={balances.isPending}/>}
      </>}/>
    {sections.map((section, index) => <DocBand key={section.id} id={section.id} index={String(index + 1).padStart(2, '0')} title={section.title} note={section.note}>{section.body}</DocBand>)}
    <DocEvidence sources={sources}/>
  </section>;
}