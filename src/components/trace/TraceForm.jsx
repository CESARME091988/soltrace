import { Link } from '@tanstack/react-router';
import { Search } from 'lucide-react';

import { canTraceDepth, traceDepthLabel, traceDepths as levels } from '@/lib/trace-model';

export default function TraceForm({ value, onChange, depth, onDepth, maxDepth, onTrace, disabled }) {
  const maxIndex = levels.findLastIndex(level => canTraceDepth(level, maxDepth));
  const current = Math.max(0, Math.min(depth, maxIndex));
  return <form onSubmit={e => { e.preventDefault(); if (maxDepth && !disabled) onTrace(value.trim(), levels[current]); }}>
    <label htmlFor="wallet">Solana wallet address</label>
    <input id="wallet" maxLength={100} placeholder="Paste a Solana address" spellCheck={false} autoCapitalize="none" value={value} onChange={e => onChange(e.target.value)}/>
    <div className="trace-controls">
      <label>Trace depth <input type="range" min="0" max={Math.max(1, maxIndex)} value={current} disabled={maxIndex < 1} aria-valuetext={traceDepthLabel(levels[current])} onChange={e => onDepth(+e.target.value)}/>{traceDepthLabel(levels[current])}</label>
      <button className="action" disabled={!maxDepth || disabled}><Search size={16}/>Trace wallet</button>
    </div>
    {maxDepth === 1 && <p>Snapshot covers one wallet. <Link viewTransition to="/payments" className="underline">Upgrade to Deep Trace</Link> for up to five hops and the transfer graph.</p>}
    {maxDepth > 1 && <p>Deeper traces fetch additional wallets and consume more Helius credits. Collection pauses every 25 pages for approval.</p>}
  </form>;
}