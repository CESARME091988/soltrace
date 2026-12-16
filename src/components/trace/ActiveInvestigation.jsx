import { useEffect, useMemo, useRef, useState } from 'react';
import { traceDepthLabel, budgetLabel } from '@/lib/trace-model';
import { bridges } from '@/lib/bridges';
import LiveNetwork from '@/components/trace/LiveNetwork';
import Address from '@/components/Address';
import '@/components/trace/active-investigation.css';

const BRIDGE_PROGRAMS = new Set(bridges.flatMap(bridge => bridge.programs ?? []));

const clock = seconds => `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

// The active investigation stage. The intelligence environment stays on screen
// for as long as the run is alive: the opening cinematic settles into this, not
// into a static document. Every figure is counted from the retrieved pages, and
// the checkpoint says only what is confirmed.
export default function ActiveInvestigation({ view, name, tier, allowance, busy, wait, canResume, onPause, onResume, onStop, reportOpen, onToggleReport, minimized, onMinimize }) {
  const [elapsed, setElapsed] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const started = useRef(null);

  useEffect(() => {
    if (!busy) return undefined;
    if (!started.current) started.current = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  const counts = useMemo(() => {
    const rows = view?.rows ?? [];
    const peers = new Map();
    const assets = new Set();
    let bridged = 0;
    for (const row of rows) {
      for (const flow of row.transfers ?? []) {
        assets.add(flow.token);
        const other = flow.a === view.root ? flow.b : flow.a;
        if (!other || other === view.root) continue;
        const entry = peers.get(other) ?? { address: other, in: 0, out: 0 };
        if (flow.b === view.root) entry.in += 1; else entry.out += 1;
        peers.set(other, entry);
      }
      if ((row.programs ?? []).some(program => BRIDGE_PROGRAMS.has(program))) bridged += 1;
    }
    return {
      txns: new Set(rows.map(row => row.sig)).size,
      peers: [...peers.values()].sort((a, b) => (b.in + b.out) - (a.in + a.out)),
      assets: assets.size,
      bridged,
    };
  }, [view]);

  // What the retrieved pages actually show, in two or three sentences.
  const narration = useMemo(() => {
    const pages = view?.pages ?? 0;
    if (!pages) return ['Nothing read yet. The first page is one wallet’s history, newest first.'];
    const lines = [`${plural(pages, 'page', 'pages')} read: ${plural(counts.txns, 'transaction', 'transactions')} involving ${plural(counts.peers.length, 'counterparty', 'counterparties')}.`];
    const repeat = counts.peers.filter(peer => peer.in + peer.out > 1).length;
    if (repeat) lines.push(`${plural(repeat, 'counterparty appears', 'counterparties appear')} in more than one transfer, which is where a pattern starts to show.`);
    if (counts.bridged) lines.push(`${plural(counts.bridged, 'transaction invokes', 'transactions invoke')} a bridge program. An initiation is not proof of arrival on the other chain.`);
    if (counts.assets > 1) lines.push(`${plural(counts.assets, 'asset', 'assets')} moved in these pages, each counted in its own units.`);
    return lines;
  }, [view, counts]);

  if (!view) return null;

  const pages = view.pages ?? 0;
  const percent = view.budget > 0 ? Math.min(100, Math.round((pages / view.budget) * 100)) : null;
  const complete = !busy && !view.stopped && !(view.remaining > 0) && pages > 0;
  const status = busy
    ? (wait ? 'Waiting on a rate limit, then retrying the same page' : 'Reading pages')
    : view.stopped ? 'Stopped' : view.remaining ? 'Paused, resumes from the last saved page' : 'Complete';
  const state = busy ? (wait ? 'wait' : 'running') : view.stopped ? 'stopped' : view.remaining ? 'paused' : 'complete';
  // Persistence is stated only where it is known: retrieved pages are written
  // when the run pauses or completes.
  const checkpoint = !pages
    ? 'No page saved yet.'
    : busy
      ? `Page ${pages} retrieved. Saved pages are written when the run pauses or completes.`
      : `${plural(pages, 'page', 'pages')} saved to this investigation.`;

  const facts = [
    ['Pages retrieved', pages],
    ['Unique transactions', counts.txns],
    ['Counterparties', counts.peers.length],
    ['Assets', counts.assets],
    ['Bridge activity', counts.bridged],
    ['Trace depth', traceDepthLabel(view.depth)],
    ['Page budget', view.budget ? budgetLabel(view.budget) : 'No ceiling'],
    ['Elapsed this session', clock(elapsed)],
  ];

  const toggle = <button type="button" aria-expanded={reportOpen} aria-controls={reportOpen ? 'trace-report' : undefined} onClick={onToggleReport}>
    {reportOpen ? 'Hide results' : view.remaining || busy ? 'View partial results' : 'View results'}
  </button>;

  // A finished run becomes a compact summary, with the full stage one click away.
  if (complete && !expanded) {
    return <section className="ai-stage ai-stage--compact" data-state="complete" aria-label="Investigation complete">
      <div className="ai-compact-head">
        <div>
          <p className="ai-eyebrow">TRACE <i>/</i> capture complete</p>
          <h2 className="ai-name">{name || 'Wallet investigation'}</h2>
          <p className="ai-wallet"><Address address={view.root} chain="Solana"/></p>
        </div>
        <div className="ai-controls">
          {toggle}
          <button type="button" onClick={() => setExpanded(true)}>Expand visualization</button>
        </div>
      </div>
      <dl className="ai-compact-facts">
        {[['Pages retrieved', pages], ['Unique transactions', counts.txns], ['Counterparties', counts.peers.length], ['Assets', counts.assets], ['Bridge activity', counts.bridged]].map(([label, value]) => <div key={label}>
          <dt>{label}</dt>
          <dd className="mono">{value}</dd>
        </div>)}
      </dl>
      {view.msg && <p className="ai-msg">{view.msg}</p>}
    </section>;
  }

  return <section className="ai-stage" data-state={state} data-minimized={minimized || undefined} aria-label="Active investigation">
    <header className="ai-top">
      <div className="ai-top-id">
        <p className="ai-eyebrow">TRACE <i>/</i> SOLANA MAINNET</p>
        <h2 className="ai-name">{name || 'Wallet investigation'}</h2>
        <p className="ai-wallet"><Address address={view.root} chain="Solana"/></p>
      </div>
      <div className="ai-top-state">
        <p className="ai-status" data-state={state}><span aria-hidden="true" />{status}</p>
        <p className="ai-elapsed mono">{busy ? clock(elapsed) : 'session ended'}</p>
        {complete && <button type="button" className="ai-expand" onClick={() => setExpanded(false)}>Compact view</button>}
      </div>
    </header>

    <div className="ai-grid">
      <div className="ai-visual">
        {minimized
          ? <p className="ai-visual-off">Animation minimized. The figures on the right stay live.</p>
          : <LiveNetwork peers={counts.peers} running={busy} />}
      </div>
      <aside className="ai-panel" aria-label="Live intelligence">
        <p className="ai-panel-title">Live intelligence</p>
        <dl className="ai-kpis">
          {facts.map(([label, value]) => <div key={label} className="ai-kpi">
            <dt>{label}</dt>
            <dd className="mono">{value}</dd>
          </div>)}
        </dl>
        <div className="ai-checkpoint">
          <p className="ai-kpi-label">Confirmed checkpoint</p>
          <p className="ai-kpi-note">{checkpoint}</p>
          {percent !== null && <div className="ai-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>}
          {percent !== null && <p className="ai-kpi-foot">A budget is a ceiling on pages read, not a share of the wallet’s history.</p>}
        </div>
        {!tier && allowance && <p className="ai-note">Free preview: {allowance.pagesUsed} of {allowance.pages} pages used.</p>}
      </aside>
    </div>

    <div className="ai-narration" aria-live="polite">
      <p className="ai-narration-head">TRACE <span>· reading the network</span></p>
      {narration.map(line => <p key={line} className="ai-narration-line">{line}</p>)}
    </div>

    <div className="ai-controls">
      {busy && <button type="button" onClick={onPause}>Pause</button>}
      {!busy && view.remaining > 0 && !view.stopped && <button type="button" className="action" disabled={wait || !canResume} onClick={onResume}>{wait ? 'Waiting for rate limit…' : 'Resume'}</button>}
      {(busy || (view.remaining > 0 && !view.stopped)) && <button type="button" onClick={onStop}>Stop</button>}
      {toggle}
      <button type="button" aria-pressed={minimized} onClick={onMinimize}>{minimized ? 'Show animation' : 'Minimize animation'}</button>
    </div>
    {view.msg && <p className="ai-msg">{view.msg}</p>}
    {busy && <p className="ai-msg">You can leave this page. The job keeps its place and resumes when you reopen the investigation.</p>}
  </section>;
}