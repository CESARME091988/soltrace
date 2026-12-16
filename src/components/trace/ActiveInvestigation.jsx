import { useEffect, useMemo, useRef, useState } from 'react';
import { traceDepthLabel, budgetLabel } from '@/lib/trace-model';
import { completionBriefing } from '@/lib/workspace-state';
import LiveNetwork from '@/components/trace/LiveNetwork';
import { buildNetworkGraph } from '@/lib/network-graph';
import Address from '@/components/Address';
import '@/components/trace/active-investigation.css';
import '@/components/trace/capture-fit.css';

const clock = seconds => `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

// The investigation environment. It is never replaced because the data finished:
// the capture lifecycle and the visual lifecycle are separate. Every figure comes
// from the shared metrics, so it always matches the workspace and TRACE.
//
// The network takes about three quarters of the stage and the narration and the
// primary controls sit in a permanent row beneath it, so finishing an
// investigation never requires scrolling.
export default function ActiveInvestigation({ view, name, tier, allowance, busy, wait, canResume, metrics, priced, capture, checkpoint, onPause, onResume, onStop, onModule, onExplore, onFullReport, onStartAnother }) {
  const [elapsed, setElapsed] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [replay, setReplay] = useState(0);
  const started = useRef(null);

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
  const network = useMemo(() => buildNetworkGraph({ root: view?.root, peers: metrics.peers }), [view?.root, metrics]);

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
    ['Transactions', metrics.subjectTransactions ?? metrics.transactions],
    ['Direct counterparties', metrics.counterparties],
    ['Assets', metrics.assets],
    ['Pages retrieved', pages],
    ['Bridge transfers', metrics.bridgeTransfers],
    ['Elapsed this session', busy ? clock(elapsed) : '—'],
  ];

  const secondary = [
    ['Trace depth', traceDepthLabel(view.depth)],
    ['Page budget', view.budget ? budgetLabel(view.budget) : 'No ceiling'],
    ['Checkpoint', checkpoint.text],
  ];

  return <section className="ai-stage" data-state={state} aria-label="Active investigation">
    <header className="ai-top">
      <div className="ai-top-id">
        <p className="ai-eyebrow">TRACE <i>/</i> SOLANA MAINNET</p>
        <h2 className="ai-name">{name || 'Wallet investigation'}</h2>
        <p className="ai-wallet"><Address address={view.root} chain="Solana"/></p>
      </div>
      <div className="ai-top-state">
        <p className="ai-status" data-state={state}><span aria-hidden="true" />{status}</p>
        <p className="ai-elapsed mono">{busy ? clock(elapsed) : 'session ended'}</p>
      </div>
    </header>

    <div className="ai-grid">
      <div className="ai-visual">
        {minimized
          ? <p className="ai-visual-off">Animation minimized. The figures on the right stay live.</p>
          : <LiveNetwork key={replay} graph={network} running={busy}/>}
      </div>
      <aside className="ai-panel" aria-label="Live intelligence">
        <p className="ai-panel-title">Live intelligence</p>
        <dl className="ai-kpis">
          {facts.map(([label, value]) => <div key={label} className="ai-kpi">
            <dt>{label}</dt>
            <dd className="mono">{value}</dd>
          </div>)}
        </dl>
        <dl className="ai-secondary">
          {secondary.map(([label, value]) => <div key={label}>
            <dt>{label}</dt>
            <dd className="mono">{value}</dd>
          </div>)}
        </dl>
        {!tier && allowance && <p className="ai-note">Free preview: {allowance.pagesUsed} of {allowance.pages} pages used.</p>}
      </aside>
    </div>

    <div className="ai-bottom">
      {complete && brief.actions.length > 0 && <div className="ai-brief">
        <p className="ai-brief-head">Where to go next</p>
        <ul className="ai-brief-actions">
          {brief.actions.map(action => <li key={action.id}>
            <button type="button" onClick={() => onModule(action.module)}>{action.label}</button>
          </li>)}
        </ul>
      </div>}

      <div className="ai-narration" aria-live="polite">
        <p className="ai-narration-head">TRACE <span>· {complete ? 'capture complete' : 'reading the network'}</span></p>
        {narration.map(line => <p key={line} className="ai-narration-line">{line}</p>)}
        {view.msg && <p className="ai-msg">{view.msg}</p>}
        {busy && <p className="ai-msg">You can leave this page. The job keeps its place and resumes when you reopen the investigation.</p>}
      </div>

      <div className="ai-controls">
        {busy && <button type="button" onClick={onPause}>Pause</button>}
        {!busy && view.remaining > 0 && !view.stopped && <button type="button" className="action" disabled={wait || !canResume} onClick={onResume}>{wait ? 'Waiting for rate limit…' : 'Resume'}</button>}
        {(busy || (view.remaining > 0 && !view.stopped)) && <button type="button" onClick={onStop}>Stop</button>}
        {pages > 0 && <button type="button" className="action" onClick={onExplore}>{complete ? 'Continue exploring' : 'Open workspace'}</button>}
        {complete && <button type="button" onClick={() => setReplay(value => value + 1)}>Replay visualization</button>}
        {pages > 0 && <button type="button" onClick={onFullReport}>Full report</button>}
        <button type="button" aria-pressed={minimized} onClick={() => setMinimized(value => !value)}>{minimized ? 'Show animation' : 'Minimize animation'}</button>
        <button type="button" onClick={onStartAnother}>Start another</button>
      </div>
    </div>
  </section>;
}