import { useEffect, useMemo, useRef, useState } from 'react';
import { traceDepthLabel, budgetLabel } from '@/lib/trace-model';
import { bridges } from '@/lib/bridges';
import LiveNetwork from '@/components/trace/LiveNetwork';
import '@/components/trace/phase2.css';

const BRIDGE_PROGRAMS = new Set(bridges.flatMap(bridge => bridge.programs ?? []));

const clock = seconds => `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;

// The active investigation stage. The intelligence environment stays on screen
// for as long as the run is alive: the opening cinematic settles into this, not
// into a static document. Every figure is counted from the retrieved pages.
export default function ActiveInvestigation({ view, name, tier, allowance, busy, wait, canResume, onPause, onResume, onStop, reportOpen, onToggleReport, minimized, onMinimize }) {
  const [elapsed, setElapsed] = useState(0);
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

  if (!view) return null;
  const pages = view.pages ?? 0;
  const percent = view.budget > 0 ? Math.min(100, Math.round((pages / view.budget) * 100)) : null;
  const status = busy
    ? (wait ? 'Waiting on a rate limit, then retrying the same page' : 'Reading pages')
    : view.stopped ? 'Stopped' : view.remaining ? 'Paused, resumes from the last saved page' : 'Complete';
  const state = busy ? (wait ? 'wait' : 'running') : view.stopped ? 'stopped' : view.remaining ? 'paused' : 'complete';
  const checkpoint = pages
    ? (busy ? `Page ${pages} is saved. New pages are written when the run pauses or completes.` : `Page ${pages} saved to this investigation.`)
    : 'No checkpoint yet.';

  const facts = [
    ['Pages retrieved', pages],
    ['Unique transactions', counts.txns],
    ['Counterparties', counts.peers.length],
    ['Assets', counts.assets],
    ['Bridge activity', counts.bridged],
    ['Elapsed this session', clock(elapsed)],
    ['Depth', traceDepthLabel(view.depth)],
    ['Page budget', view.budget ? budgetLabel(view.budget) : 'No ceiling'],
  ];

  return <section className="ai-stage" data-state={state} data-minimized={minimized || undefined} aria-label="Active investigation">
    {!minimized && <div className="ai-visual">
      <LiveNetwork peers={counts.peers} running={busy} />
    </div>}
    <div className="ai-body">
      <p className="ai-eyebrow">TRACE <i>/</i> SOLANA MAINNET</p>
      <h2 className="ai-name">{name || 'Wallet investigation'}</h2>
      <p className="ai-wallet mono">{view.root}</p>
      <p className="ai-status" data-state={state}><span aria-hidden="true" />{status}</p>
      {!minimized && <dl className="ai-facts">
        {facts.map(([label, value]) => <div key={label}>
          <dt>{label}</dt>
          <dd className="mono">{value}</dd>
        </div>)}
        <div className="ai-checkpoint"><dt>Checkpoint</dt><dd>{checkpoint}</dd></div>
      </dl>}
      {!minimized && percent !== null && <div className="ai-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>}
      {!minimized && !tier && allowance && <p className="ai-note">Free preview: {allowance.pagesUsed} of {allowance.pages} pages used.</p>}
      <div className="ai-controls">
        {busy && <button type="button" onClick={onPause}>Pause</button>}
        {!busy && view.remaining > 0 && !view.stopped && <button type="button" className="action" disabled={wait || !canResume} onClick={onResume}>{wait ? 'Waiting for rate limit…' : 'Resume'}</button>}
        {(busy || (view.remaining > 0 && !view.stopped)) && <button type="button" onClick={onStop}>Stop</button>}
        {pages > 0 && <button type="button" aria-expanded={reportOpen} aria-controls={reportOpen ? 'trace-report' : undefined} onClick={onToggleReport}>{reportOpen ? 'Hide results' : view.remaining || busy ? 'View partial results' : 'View results'}</button>}
        <button type="button" aria-pressed={minimized} onClick={onMinimize}>{minimized ? 'Show animation' : 'Minimize animation'}</button>
      </div>
      {view.msg && <p className="ai-msg">{view.msg}</p>}
      {busy && <p className="ai-msg">You can leave this page. The job keeps its place and resumes when you reopen the investigation.</p>}
    </div>
  </section>;
}