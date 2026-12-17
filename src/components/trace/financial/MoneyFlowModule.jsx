import { useState } from 'react';
import { Network } from 'lucide-react';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION, PRICE_NOTE } from '@/lib/value-moved-config';
import { durationText } from '@/lib/value-moved-analytics';
import FinancialSummary from '@/components/trace/financial/FinancialSummary';
import MoneyFlowExplorer from '@/components/trace/explorer/MoneyFlowExplorer';
import ValueOverTime from '@/components/trace/ValueOverTime';
import ValueSankey from '@/components/trace/ValueSankey';
import TokenMix from '@/components/trace/TokenMix';
import TopWallets from '@/components/trace/TopWallets';
import ValueKpis from '@/components/trace/ValueKpis';
import '@/components/trace/financial/money-flow.css';

// The Money Flow module.
//
//   header      one compact line, supplied by the module frame that holds it
//   ribbon      four figures, one movement basis, definitions one click away
//   churn       one compact row of round-trip evidence, never a banner
//   views       flow map, destinations, assets, timeline, evidence
//   map         the dominant surface, drawn by the explorer
//
// The map stays mounted while another view is open, so its filters, its camera
// and its selection survive a look at the evidence and come back untouched.
const VIEWS = [
  ['flow', 'Flow map'],
  ['destinations', 'Destinations'],
  ['assets', 'Assets'],
  ['timeline', 'Timeline'],
  ['evidence', 'Evidence'],
];

export default function MoneyFlowModule({
  investigationId, totals, bridge, coverage, analytics, analyticsChurn, disabled,
  version, status, unresolved, focusRequest, onSection, onTrace, onPinWallet, onFocusWallet, onFilterDestination,
}) {
  const [basis, setBasis] = useState('churn-free');
  const [view, setView] = useState('flow');
  // The map's own round-trip control is the only one; this reads its state so
  // the module can say when the chart population differs from the ribbon's.
  const [chartChurn, setChartChurn] = useState(false);
  const [selected, setSelected] = useState(null);
  const [churnOpen, setChurnOpen] = useState(false);

  const churn = analytics?.churn ?? null;
  const flowAnalytics = chartChurn && analyticsChurn ? analyticsChurn : analytics;
  const excludesRoundTrips = basis === 'churn-free';
  const mismatch = excludesRoundTrips === chartChurn;

  const openInNetwork = () => {
    if (selected) {
      window.dispatchEvent(new CustomEvent('soltrace:trace-guide', { detail: { type: 'wallet', address: selected } }));
      return;
    }
    onSection?.('counterparties');
  };

  return <div className="mf">
    <FinancialSummary totals={totals} bridge={bridge} coverage={coverage} basis={basis} onBasis={setBasis} onSection={onSection}/>

    {churn?.legs > 0 && <div className="mf-churn">
      <button type="button" className="mf-churn-pill" aria-expanded={churnOpen} onClick={() => setChurnOpen(value => !value)}>
        <i aria-hidden="true" />
        {churn.txCount} suspected round-trip {churn.txCount === 1 ? 'transaction' : 'transactions'} · {formatUsd(churn.usd)} · {churn.legs} legs
      </button>
      {churn.seconds ? <span className="mf-churn-time">cycled in {durationText(churn.seconds)}</span> : null}
      <span className="mf-churn-basis">chart {chartChurn ? 'includes' : 'excludes'} them</span>
      {mismatch && <span className="mf-churn-warn">the figures above {excludesRoundTrips ? 'exclude' : 'include'} them</span>}
    </div>}

    {churnOpen && churn?.legs > 0 && <div className="mf-churn-detail">
      <p>
        A return movement matched to an earlier outflow: one transaction or under a minute apart, same token, same size
        within five percent. A match of size and timing is not proof of a flash loan; only a recorded flash instruction
        raises a match to verified flash-loan activity.
      </p>
      <p className="mf-churn-detail-note">
        {excludesRoundTrips
          ? 'The ribbon excludes these legs from received, sent and net. Select All observed movements to include them.'
          : 'The ribbon includes these legs in received, sent and net.'}
        {mismatch ? ` The map is showing the opposite population; use the round-trip control in the toolbar to match it.` : ''}
      </p>
      <div className="mf-churn-actions">
        <button type="button" onClick={() => setBasis('all')} disabled={basis === 'all'}>Include in the figures</button>
        <button type="button" onClick={() => setBasis('churn-free')} disabled={basis === 'churn-free'}>Exclude from the figures</button>
        <button type="button" onClick={() => onSection?.('priced')}>Open the priced evidence</button>
      </div>
    </div>}

    <nav className="mf-views" role="tablist" aria-label="Money flow views">
      {VIEWS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={view === id}
        data-active={view === id || undefined} onClick={() => setView(id)}>{label}</button>)}
      <button type="button" className="mf-views-network" onClick={openInNetwork} title="Open the radial relationship map">
        <Network size={13} aria-hidden="true"/> Open in Network
      </button>
    </nav>

    {/* The map is never unmounted: its filters, camera and selection are the
        reader's work, and switching views must not throw them away. */}
    <div className="mf-map" hidden={view !== 'flow'}>
      <MoneyFlowExplorer
        investigationId={investigationId}
        enabled
        version={version}
        focusRequest={focusRequest}
        disabled={disabled}
        onTrace={onTrace}
        onPinWallet={onPinWallet}
        onChurnChange={setChartChurn}
        onSelectAddress={setSelected}
        basisLabel={excludesRoundTrips ? 'Round trips excluded' : 'All movements'}
      />
    </div>

    {view === 'destinations' && <section className="mf-panel" aria-label="Destinations">
      <ValueSankey analytics={flowAnalytics} onSelect={group => {
        onFilterDestination?.(group);
        const address = group.addresses?.[0];
        if (address) onFocusWallet?.(address);
        setView('flow');
      }}/>
      <TopWallets analytics={analytics} onFocus={address => { onFocusWallet?.(address); setView('flow'); }}/>
    </section>}

    {view === 'assets' && <section className="mf-panel" aria-label="Assets">
      <TokenMix analytics={analytics}/>
      <p className="mf-note">Token quantities are counted in their own units and never summed across assets. A dollar figure is a historical price point at the moment each leg moved.</p>
    </section>}

    {view === 'timeline' && <section className="mf-panel" aria-label="Timeline">
      <ValueOverTime analytics={analytics}/>
      <p className="mf-note">Historical value over the observed window. The playback strip under the flow map replays the same transfers in the order they settled.</p>
    </section>}

    {view === 'evidence' && <section className="mf-panel" aria-label="Financial evidence">
      <p className="mf-status">{status}
        {unresolved?.count > 0 && ` · ${unresolved.count} unresolved record${unresolved.count === 1 ? '' : 's'} (${formatUsd(unresolved.usd)} potential, not counted)`}
        {unresolved?.conflicts > 0 && ` · ${unresolved.conflicts} conflicting valuation${unresolved.conflicts === 1 ? '' : 's'} withheld`}
      </p>
      <ValueKpis analytics={analytics}/>
      <p className="mf-note">Each observed leg is counted once: the gross figure counts every observed leg once along the traced path, and value for which no further movement was retrieved is disclosed rather than counted as exits.</p>
      {onSection && <button type="button" className="mf-action" onClick={() => onSection('priced')}>Open priced transfers</button>}
    </section>}

    <footer className="mf-foot">
      <a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a>
      <span>{PRICE_NOTE}</span>
    </footer>
  </div>;
}