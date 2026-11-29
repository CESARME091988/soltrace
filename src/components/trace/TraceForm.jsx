import { Link } from '@tanstack/react-router';
import { Search } from 'lucide-react';

import { canTraceDepth, traceDepthLabel, traceDepths as levels } from '@/lib/trace-model';

export default function TraceForm({ value, onChange, depth, onDepth, maxDepth, onTrace, busy, wait, preview, ownerTest }) {
  const maxIndex = levels.findLastIndex(level => canTraceDepth(level, maxDepth));
  const current = Math.max(0, Math.min(depth, maxIndex));
  const disabled = !maxDepth || busy || wait;
  return <form onSubmit={e => { e.preventDefault(); if (!disabled) onTrace(value.trim(), levels[current]); }}>
    <label htmlFor="wallet">Solana wallet address</label>
    <input id="wallet" maxLength={100} placeholder="Paste a Solana address" spellCheck={false} autoCapitalize="none" value={value} onChange={e => onChange(e.target.value)}/>
    <div className="trace-controls">
      <label>Trace depth <input type="range" min="0" max={Math.max(1, maxIndex)} value={current} disabled={maxIndex < 1} aria-valuetext={traceDepthLabel(levels[current])} onChange={e => onDepth(+e.target.value)}/>{traceDepthLabel(levels[current])}</label>
      <button type="submit" className="action hover:!bg-primary" disabled={disabled}><Search size={16} aria-hidden="true"/>{busy ? 'Tracing wallet…' : wait ? 'Waiting for rate limit…' : 'Trace wallet'}</button>
    </div>
    {maxDepth === 0 && preview?.exhausted && <p>Free preview used ({preview.pagesUsed} of {preview.pages} pages). <Link viewTransition to="/payments" className="underline">View plans</Link> to keep tracing.</p>}
    {maxDepth === 1 && (preview
      ? <p>Free preview: one wallet, {preview.remaining} of {preview.pages} pages left{preview.wallet ? ' on this wallet' : ''}. <Link viewTransition to="/payments" className="underline">Upgrade</Link> for more hops and pages.</p>
      : <p>Snapshot covers one wallet.{!ownerTest && <> <Link viewTransition to="/payments" className="underline">Upgrade to Deep Trace</Link> for up to five hops and the transfer graph.</>}</p>)}
    {maxDepth > 1 && <p>Deeper traces fetch additional wallets and consume more Helius credits. Collection pauses every 25 pages for approval.</p>}
  </form>;
}