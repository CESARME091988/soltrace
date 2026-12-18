import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Pause, Play, Square } from 'lucide-react';
import { toast } from 'sonner';
import { traceDepthLabel, budgetLabel } from '@/lib/trace-model';
import { completionBriefing } from '@/lib/workspace-state';
import LiveNetwork from '@/components/trace/LiveNetwork';
import { buildNetworkGraph, directionText } from '@/lib/network-graph';
import { historicalScope } from '@/lib/counterparty-scope';
import { formatUsd } from '@/lib/trace-insights';
import Address from '@/components/Address';
import useTraceEntity from '@/hooks/useTraceEntity';
import '@/components/trace/active-investigation.css';
import '@/components/trace/capture-fit.css';

const clock = seconds => `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;
const dayOf = seconds => (seconds ? new Date(seconds * 1000).toISOString().slice(0, 10) : null);
const EXPLORER = 'https://solscan.io/account/';

const CLASSIFICATION = {
  cex_hot: 'Exchange wallet',
  cex_deposit: 'Exchange deposit address',
  bridge: 'Bridge',
  dex_pool: 'Liquidity pool',
  protocol: 'Program',
  scam: 'Flagged address',
  user_defined: 'Your label',
};

// The investigation environment. It is never replaced because the data finished:
// the capture lifecycle and the visual lifecycle are separate. Every figure comes
// from the shared metrics, so it always matches the workspace and TRACE.
//
// The screen has four areas and nothing else: a compact header, the network as the
// dominant surface, TRACE beside it, and one row of status and actions. The
// network's own toolbar holds the camera and replay controls, so no action appears
// twice.
export default function ActiveInvestigation({ view, name, busy, wait, canResume, metrics, priced, capture, checkpoint, labelFor, onPause, onResume, onStop, onModule, onExplore, onFullReport, onStartAnother }) {
  const [elapsed, setElapsed] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [selected, setSelected] = useState(null);
  // Below the wide layout TRACE starts as a collapsed sheet, so the network is the
  // first thing on the screen.
  const [panelOpen, setPanelOpen] = useState(true);
  const entityCanvas = useRef(null);
  const started = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(max-width: 900px)').matches) setPanelOpen(false);
  }, []);

  useEffect(() => {
    if (!busy) return undefined;
    if (!started.current) started.current = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  const pages = view?.pages ?? 0;
  const complete = !!view && !busy && !view.stopped && !(view.remaining > 0) && pages > 0;

  // The completed investigation opens with the strongest observation the pages
  // support, and offers only the actions that observation makes possible.
  const brief = useMemo(() => completionBriefing({ metrics, priced }), [metrics, priced]);

  // One normalized graph for the whole stage. The peer map is keyed by address and
  // its values are transfer arrays, so the adapter is the only place that turns
  // them into counts: the renderer never does arithmetic on an array or invents an
  // identity from an index.
  const graph = useMemo(() => buildNetworkGraph({ root: view?.root, peers: metrics.peers }), [view?.root, metrics]);
  // Reconciled historical valuation. A counterparty array is admitted only with the
  // scope that produced it and only when the stored run is current, so a stale or
  // foreign payload can never put a dollar figure beside a wallet. Nothing here
  // re-prices, estimates or mixes a historical value with a current one.
  const valuation = useMemo(() => {
    const rows = priced?.counterparties ?? null;
    if (!rows?.length || priced?.stale) return null;
    const scope = historicalScope(priced.counterpartyScope, rows.length);
    if (!scope) return null;
    return { scope, byAddress: new Map(rows.map(row => [row.address, row])) };
  }, [priced]);
  // Available entity names and the reconciled value are attached here, so a
  // recognised service reads as its name and an unlabelled wallet keeps its
  // shortened address. A wallet with no priced transfer is not a zero-dollar
  // wallet: its value stays null and the panel says so.
  const network = useMemo(() => {
    const nodes = graph.nodes.map(node => {
      const label = labelFor?.(node.address) ?? null;
      const value = valuation?.byAddress.get(node.address) ?? null;
      const pricedLegs = value ? (value.pricedIn ?? 0) + (value.pricedOut ?? 0) : 0;
      return {
        ...node,
        label: label?.entity ?? node.label,
        classification: label?.category ?? node.classification,
        valued: pricedLegs > 0,
        usd: pricedLegs > 0 ? Math.round(((value.inUsd ?? 0) + (value.outUsd ?? 0)) * 100) / 100 : null,
        unpriced: value ? (value.unpricedIn ?? 0) + (value.unpricedOut ?? 0) : null,
        valuation: value ? { inUsd: value.inUsd ?? 0, outUsd: value.outUsd ?? 0, pricedLegs, basis: 'historical' } : null,
      };
    });
    return { ...graph, nodes, hasValue: nodes.some(node => node.valued) };
  }, [graph, labelFor, valuation]);
  const chosen = useMemo(() => network.nodes.find(node => node.id === selected) ?? null, [network, selected]);

  // TRACE reads the reader: a selection focuses it, capture makes it listen.
  const entity = useTraceEntity(entityCanvas, chosen ? 'focusing' : busy ? 'listening' : 'idle');
  useEffect(() => { if (chosen) entity.current?.pulse(); }, [chosen, entity]);

  const narration = useMemo(() => {
    if (complete) return [brief.headline, ...brief.lines];
    if (!pages) return ['Nothing read yet. The first page is one wallet’s history, newest first.'];
    const lines = [`${plural(pages, 'page', 'pages')} read: ${plural(metrics.transactions, 'transaction', 'transactions')} involving ${plural(metrics.counterparties, 'direct counterparty', 'direct counterparties')}.`];
    if (metrics.repeated) lines.push(`${plural(metrics.repeated, 'counterparty appears', 'counterparties appear')} in more than one transfer, which is where a pattern starts to show.`);
    if (metrics.bridgePrograms) lines.push(`${plural(metrics.bridgePrograms, 'transaction invokes', 'transactions invoke')} a bridge program. An initiation is not proof of arrival on the other chain.`);
    return lines;
  }, [complete, pages, metrics, brief]);

  if (!view) return null;

  // Capture status and persistence come from the run, so this stage and the
  // workspace can never disagree about either.
  const status = capture.label;
  // The visual state keeps its own names; the status text comes from the run.
  const state = capture.state === 'capturing' ? (wait ? 'wait' : 'running') : capture.state;

  const facts = [
    ['Transactions analyzed', metrics.transactions, metrics.subjectTransactions !== metrics.transactions ? `${metrics.subjectTransactions} with direct transfers` : null],
    ['Direct counterparties', metrics.counterparties],
    ['Assets', metrics.assets],
  ];

  const secondary = [
    ['Trace depth', traceDepthLabel(view.depth)],
    ['Page budget', view.budget ? budgetLabel(view.budget) : 'No ceiling'],
    ['Checkpoint', checkpoint.text],
  ];

  // A selected wallet is described with the counts the pages actually hold.
  const assets = chosen ? new Set([...(chosen.inRefs ?? []), ...(chosen.outRefs ?? [])].map(ref => ref.token).filter(Boolean)).size : 0;
  const times = chosen ? [...(chosen.inRefs ?? []), ...(chosen.outRefs ?? [])].map(ref => ref.time).filter(Boolean) : [];
  const first = times.length ? dayOf(Math.min(...times)) : null;
  const last = times.length ? dayOf(Math.max(...times)) : null;
  const relationship = chosen
    ? `This wallet exchanged ${plural(chosen.count, 'transfer', 'transfers')} with the subject: ${plural(chosen.inCount, 'incoming', 'incoming')} and ${plural(chosen.outCount, 'outgoing', 'outgoing')}.`
    : '';

  async function copySelected() {
    try {
      await navigator.clipboard.writeText(chosen.address);
      toast.success('Address copied', { duration: 1600 });
    } catch {
      toast.error('Clipboard unavailable. Select the address to copy it.');
    }
  }

  return <section className="ai-stage" data-state={state} aria-label="Active investigation">
    <header className="ai-top">
      <div className="ai-top-id">
        <p className="ai-eyebrow">TRACE <i>/</i> SOLANA MAINNET</p>
        <h2 className="ai-name">{name || 'Wallet investigation'}</h2>
        <p className="ai-wallet"><Address address={view.root} chain="Solana"/></p>
      </div>
      <div className="ai-top-actions">
        <p className="ai-status" data-state={state}><span aria-hidden="true"/>{status}</p>
        <span className="ai-elapsed mono">{busy ? clock(elapsed) : 'session ended'}</span>
        <span className="ai-capture">
          {onPause && busy && <button type="button" onClick={onPause} aria-label="Pause capture" title="Pause capture"><Pause size={13} aria-hidden="true"/></button>}
          {onResume && !busy && view.remaining > 0 && !view.stopped && <button type="button" disabled={wait || !canResume} onClick={onResume} aria-label="Resume capture" title="Resume capture"><Play size={13} aria-hidden="true"/></button>}
          {onStop && (busy || (view.remaining > 0 && !view.stopped)) && <button type="button" onClick={onStop} aria-label="Stop capture" title="Stop capture"><Square size={12} aria-hidden="true"/></button>}
        </span>
        {pages > 0 && <button type="button" className="ai-primary" onClick={onExplore}>{complete ? 'Continue exploring' : 'Open workspace'}</button>}
      </div>
    </header>

    <div className="ai-grid">
      <div className="ai-visual">
        {minimized
          ? <p className="ai-visual-off">Animation minimized. The figures on the right stay live.</p>
          : <LiveNetwork graph={network} running={busy} selected={selected} onSelect={setSelected}/>}
        {!busy && pages > 0 && <p className="doc-line">Transactions analyzed: {metrics.transactions}{metrics.bridgeResolved != null && metrics.bridgeTransfers > 0 ? ` · ${metrics.bridgeResolved} bridge destinations identified` : ''}</p>}
      </div>

      <aside className="ai-panel" data-open={panelOpen || undefined} aria-label="TRACE intelligence">
        <div className="ai-panel-head">
          <p className="ai-panel-title">TRACE <i>/</i> intelligence</p>
          <button type="button" className="ai-panel-toggle" aria-expanded={panelOpen} onClick={() => setPanelOpen(value => !value)}>
            {panelOpen ? 'Hide' : 'Show'}
          </button>
        </div>

        <div className="ai-entity" aria-hidden="true"><canvas ref={entityCanvas}/></div>

        <div className="ai-panel-body">
          {chosen ? <div className="ai-selected">
            <p className="ai-selected-name">{chosen.label ?? 'Unlabelled wallet'}</p>
            <p className="ai-selected-address"><Address address={chosen.address} chain="Solana"/></p>
            <p className="ai-selected-meta">
              {directionText(chosen.direction)}
              {chosen.classification ? ` · ${CLASSIFICATION[chosen.classification] ?? chosen.classification}` : ''}
            </p>
            <dl className="ai-selected-facts">
              <div><dt>Incoming</dt><dd className="mono">{chosen.inCount}</dd></div>
              <div><dt>Outgoing</dt><dd className="mono">{chosen.outCount}</dd></div>
              <div><dt>Transactions</dt><dd className="mono">{chosen.txCount}</dd></div>
              <div><dt>Assets</dt><dd className="mono">{assets}</dd></div>
              <div><dt>First observed</dt><dd className="mono">{first ?? '—'}</dd></div>
              <div><dt>Last observed</dt><dd className="mono">{last ?? '—'}</dd></div>
            </dl>
            <p className="ai-selected-value">
              Confirmed value: <b className="mono">{chosen.valued ? formatUsd(chosen.usd) : 'no priced transfer'}</b>
              {chosen.valued && chosen.valuation && (chosen.valuation.inUsd > 0 || chosen.valuation.outUsd > 0) && <span>
                {' '}· in <b className="mono">{chosen.valuation.inUsd > 0 ? formatUsd(chosen.valuation.inUsd) : 'none'}</b>
                {' '}· out <b className="mono">{chosen.valuation.outUsd > 0 ? formatUsd(chosen.valuation.outUsd) : 'none'}</b>
              </span>}
            </p>
            {chosen.unpriced > 0 && <p className="ai-note">
              {plural(chosen.unpriced, 'transfer has', 'transfers have')} no historical price, so the figure above covers only the priced ones.
            </p>}
            {valuation && <p className="ai-note">
              Historical value at the time each transfer moved, from the reconciled pricing run
              {valuation.scope.coverage != null ? ` · ${valuation.scope.coverage}% of the subject's transfers priced` : ''}.
            </p>}
            <p className="ai-read">{relationship}</p>
            <div className="ai-selected-actions">
              <button type="button" onClick={() => onModule('transfers')}>View transactions</button>
              <button type="button" onClick={() => onModule('network')}>Explore relationship</button>
              <button type="button" onClick={() => setSelected(null)}>Return to subject</button>
              <button type="button" onClick={copySelected}>Copy address</button>
              <a className="ai-selected-explorer" href={`${EXPLORER}${encodeURIComponent(chosen.address)}`} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={12} aria-hidden="true"/> Explorer
              </a>
            </div>
          </div> : <div className="ai-summary">
            <dl className="ai-kpis">
              {facts.map(([label, value, note]) => <div key={label} className="ai-kpi">
                <dt>{label}</dt>
                <dd className="mono">{value}</dd>
                {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
              </div>)}
            </dl>
            <p className="ai-read">
              {pages
                ? `These are the ${plural(metrics.transactions, 'transaction', 'transactions')} in the ${plural(pages, 'page', 'pages')} read. Select a wallet in the network to see the evidence behind it.`
                : 'The network fills as pages are read. Select a wallet to see the evidence behind it.'}
            </p>
            <p className="ai-note">Limitation: only the pages read are described. A counterparty with no further movement in those pages is not evidence that nothing happened elsewhere.</p>
            {valuation && <p className="ai-note">
              Value basis: historical pricing at the time each transfer moved
              {valuation.scope.coverage != null ? `, ${valuation.scope.coverage}% of the subject's transfers priced` : ''}.
            </p>}
          </div>}

          {complete && brief.actions.length > 0 && <div className="ai-brief">
            <p className="ai-brief-head">Where to go next</p>
            <ul className="ai-brief-actions">
              {brief.actions.map(action => <li key={action.id}>
                <button type="button" onClick={() => onModule(action.module)}>{action.label}</button>
              </li>)}
            </ul>
          </div>}

          <dl className="ai-secondary">
            {secondary.map(([label, value]) => <div key={label}>
              <dt>{label}</dt>
              <dd className="mono">{value}</dd>
            </div>)}
          </dl>
        </div>
      </aside>
    </div>

    <footer className="ai-bottom">
      <div className="ai-narration" aria-live="polite">
        <p className="ai-narration-head">TRACE <span>· {complete ? 'capture complete' : 'reading the network'}</span></p>
        {narration.map(line => <p key={line} className="ai-narration-line">{line}</p>)}
        {view.msg && <p className="ai-msg">{view.msg}</p>}
        {busy && <p className="ai-msg">You can leave this page. The job keeps its place and resumes when you reopen the investigation.</p>}
      </div>
      <div className="ai-controls">
        {pages > 0 && <button type="button" onClick={onFullReport}>Full report</button>}
        <button type="button" aria-pressed={minimized} onClick={() => setMinimized(value => !value)}>{minimized ? 'Show animation' : 'Minimize animation'}</button>
        <button type="button" onClick={onStartAnother}>Start another</button>
      </div>
    </footer>
  </section>;
}