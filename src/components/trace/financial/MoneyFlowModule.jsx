import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, Download, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { getMoneyFlow } from '@/lib/money-flow-api';
import { BASIS_OPTIONS, walletEvidenceFilter } from '@/lib/financial-dashboard';
import { openModuleForWallet } from '@/lib/workspace-focus';
import { shortAddress } from '@/lib/value-moved-analytics';
import MoneyFlowDashboard from '@/components/trace/dashboard/MoneyFlowDashboard';
import HistoricalPriceBadge from '@/components/trace/financial/HistoricalPriceBadge';
import AssetsView from '@/components/trace/dashboard/AssetsView';
import MoneyFlowExplorer from '@/components/trace/explorer/MoneyFlowExplorer';
import PricedTransfersTable from '@/components/trace/PricedTransfersTable';
import '@/components/trace/dashboard/dashboard.css';
import '@/components/trace/financial/money-flow.css';

const VIEWS = [
  ['overview', 'Overview'],
  ['route', 'Route map'],
  ['assets', 'Assets'],
  ['evidence', 'Evidence'],
];

const day = seconds => new Date(seconds * 1000).toISOString().slice(0, 10);

// The Money Flow module.
//
//   header      one compact line: subject, movement basis, window, export
//   tabs        Overview (default), Route map, Assets, Evidence
//   overview    four figures, two synchronized rankings, selection strip
//   route map   the existing financial map, unchanged and fully functional
//
// One population is fetched here and handed to the dashboard and the map, and
// one movement basis is held here and handed to every surface, so a ranking, a
// drawing, a breakdown and an evidence list can never read different snapshots
// or answer different questions.
export default function MoneyFlowModule({
  investigationId, totals, bridge, coverage, analytics, analyticsChurn, disabled,
  version, status, unresolved, focusRequest, onSection, onTrace, onPinWallet, onFocusWallet,
  onFilterDestination, onPrice, running, onExportCsv,
}) {
  const [view, setView] = useState('overview');
  const [basis, setBasis] = useState('churn-free');
  const [selected, setSelected] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [focusAt, setFocusAt] = useState(0);

  const fetchFlow = useServerFn(getMoneyFlow);
  const query = useQuery({
    queryKey: ['money-flow-basis', investigationId, version ?? ''],
    queryFn: () => fetchFlow({ data: { investigationId, includeChurn: true } }),
    enabled: !!investigationId,
    staleTime: 30000,
    retry: false,
  });
  const flow = query.data ?? null;

  // Named for what it is: a local `window` here shadowed the browser's global,
  // so every dispatch inside this component threw.
  const investigationWindow = useMemo(() => {
    const times = (flow?.legs ?? []).map(leg => Number(leg.time) || 0).filter(Boolean);
    if (!times.length) return null;
    return `${day(Math.min(...times))} \u2192 ${day(Math.max(...times))}`;
  }, [flow]);

  const copy = async address => {
    try { await navigator.clipboard.writeText(address); toast.success('Address copied.'); }
    catch { toast.error('The address could not be copied.'); }
  };

  // Open in Network opens the network module and focuses the selected wallet.
  const openInNetwork = address => {
    if (address) {
      openModuleForWallet(address, 'network', { reportFocus: true });
      return;
    }
    onSection?.('counterparties');
  };

  // The evidence question names the wallet and its movement basis, so a second
  // wallet can never be answered with the first wallet's cached page.
  const inspect = (address, detail) => {
    setEvidence(address ? {
      address,
      label: detail?.label || '',
      transfers: detail?.legs ?? 0,
      unpriced: detail?.unpricedLegs ?? 0,
    } : null);
    setView('evidence');
  };

  const evidenceFilter = walletEvidenceFilter({ ...(evidence ?? {}), basis });

  // Timeline opens on this wallet: the request survives the module switch and is
  // consumed by the timeline when it mounts.
  // Open Timeline opens the timeline and filters it to the selected wallet.
  const openTimeline = address => openModuleForWallet(address, 'timeline');

  const openRoute = () => {
    if (selected) setFocusAt(Date.now());
    setView('route');
  };

  return <div className="fd">
    <header className="fd-head">
      <div className="fd-head-left">
        <h3>Money Flow</h3>
        {flow?.wallet && <span className="fd-wallet">
          {shortAddress(flow.wallet)}
          <button type="button" onClick={() => copy(flow.wallet)} aria-label="Copy subject wallet address" title={flow.wallet}>
            <Copy size={11} aria-hidden="true"/>
          </button>
        </span>}
      </div>
      <div className="fd-head-right">
        <select className="fd-select" value={basis} onChange={event => setBasis(event.target.value)}
          aria-label="Movement basis">
          {BASIS_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        {investigationWindow && <span className="fd-chip" title="The investigation window this evidence covers">{investigationWindow}</span>}
        {onPrice && <button type="button" className="trace-price-action" onClick={onPrice} disabled={running || disabled}>
          <RefreshCw size={14} aria-hidden="true"/>
          {running ? 'Pricing transfers\u2026' : totals ? 'Re-price' : 'Price transfers'}
        </button>}
        <details className="fd-menu">
          <summary><Download size={12} aria-hidden="true"/> Export</summary>
          <div className="fd-menu-list">
            {onExportCsv && <button type="button" onClick={() => onExportCsv()}>Export CSV</button>}
            <button type="button" onClick={() => setView('evidence')}>Open priced evidence</button>
            {onSection && <button type="button" onClick={() => onSection('priced')}>Open full report</button>}
          </div>
        </details>
      </div>
    </header>

    <HistoricalPriceBadge coverage={coverage}/>

    <nav className="fd-tabs" role="tablist" aria-label="Money flow views">
      {VIEWS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={view === id}
        data-active={view === id || undefined}
        onClick={() => (id === 'route' ? openRoute() : setView(id))}>{label}</button>)}
      <span className="fd-tabs-note">{'Direct transfers \u00b7 Historical USD'}</span>
    </nav>

    {query.isError && <p className="fd-empty">The financial population could not be loaded.</p>}
    {/* No surface renders a figure until the population and its pricing are
        resolved. A stored summary shown while the reconciled population loads is
        a provisional total, and a provisional total that later changes under the
        reader is indistinguishable from a wrong one. */}
    {!flow && !query.isError && <div className="fd-empty" role="status">
      Reading the reconciled population and its pricing. No financial figure is shown until both are resolved.
    </div>}

    {flow && <>

    {/* The overview stays mounted too: a reader who opens the route map and comes
        back finds the same selected wallet, basis and expanded ranking. */}
    <div hidden={view !== 'overview'}>
      <MoneyFlowDashboard
        flow={flow}
        basis={basis}
        onBasis={setBasis}
        selected={selected}
        onSelect={address => setSelected(current => (current === address ? null : address))}
        onInspect={inspect}
        onNetwork={() => openInNetwork(selected)}
        onTimeline={openTimeline}
        onCopy={copy}
        onPrice={onPrice}
        running={running}
        totals={totals}
        bridge={bridge}
        coverage={coverage}
        analytics={analytics}
        status={status}
        onSection={onSection}
      />
    </div>

    {/* The map stays mounted while another view is open: its filters, camera and
        selection are the reader's work. */}
    <div hidden={view !== 'route'}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <button type="button" className="fd-chip" onClick={() => setView('overview')}>{'\u2190 Return to overview'}</button>
        {selected && <span className="fd-chip">Focused: {shortAddress(selected)}</span>}
      </div>
      <MoneyFlowExplorer
        investigationId={investigationId}
        providedFlow={flow}
        enabled
        version={version}
        hideChurn={basis === 'churn-free'}
        basisLabel={basis === 'churn-free' ? 'Round trips excluded' : 'All movements'}
        onChurnChange={include => setBasis(include ? 'all' : 'churn-free')}
        focusRequest={selected ? { address: selected, at: focusAt } : focusRequest}
        disabled={disabled}
        onTrace={onTrace}
        onPinWallet={onPinWallet}
        onSelectAddress={address => setSelected(address)}
      />
    </div>

    {view === 'assets' && <AssetsView
      legs={(flow?.legs ?? []).filter(leg => basis === 'all' || !leg.churn)}
      wallet={flow?.wallet}
      analytics={basis === 'all' ? analyticsChurn ?? analytics : analytics}
    />}

    {view === 'evidence' && <div className="fd">
      {status && <p className="fd-empty" style={{ margin: 0 }}>{status}
        {unresolved?.count > 0 && ` \u00b7 ${unresolved.count} unresolved record${unresolved.count === 1 ? '' : 's'} withheld`}
        {unresolved?.conflicts > 0 && ` \u00b7 ${unresolved.conflicts} conflicting valuation${unresolved.conflicts === 1 ? '' : 's'} withheld`}
      </p>}
      <PricedTransfersTable
        key={`${basis}:${evidence?.address ?? 'all'}`}
        investigationId={investigationId}
        wallet={flow?.wallet}
        defaultHideChurn={basis === 'churn-free'}
        groupFilter={evidenceFilter}
        onClearGroup={() => setEvidence(null)}
        onFocusWallet={address => { setSelected(address); setView('overview'); }}
      />
      <p className="fd-empty" style={{ margin: 0 }}>
        Every row is a stored priced transfer with its historical price source. Unpriced legs carry no dollar
        value and are never shown as zero.
      </p>
    </div>}

    </>}

  </div>;
}