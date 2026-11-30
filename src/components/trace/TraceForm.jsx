import { Search } from 'lucide-react';

import { canTraceDepth, traceDepthLabel, traceDepths as levels } from '@/lib/trace-model';

export default function TraceForm({ value, onChange, depth, onDepth, maxDepth, onTrace, busy }) {
  const maxIndex = levels.findLastIndex(level => canTraceDepth(level, maxDepth));
  const current = Math.max(0, Math.min(depth, maxIndex));
  const disabled = !maxDepth || busy;
  return <form onSubmit={e => { e.preventDefault(); if (!disabled) onTrace(value.trim(), levels[current]); }}>
    <label htmlFor="wallet">Solana wallet address</label>
    <input id="wallet" maxLength={100} placeholder="Paste a Solana address" spellCheck={false} autoCapitalize="none" value={value} onChange={e => onChange(e.target.value)}/>
    <div className="trace-controls">
      <label>Trace depth <input type="range" min="0" max={Math.max(1, maxIndex)} value={current} disabled={maxIndex < 1} aria-valuetext={traceDepthLabel(levels[current])} onChange={e => onDepth(+e.target.value)}/>{traceDepthLabel(levels[current])}</label>
      <button type="submit" className="action hover:!bg-primary" disabled={disabled}><Search size={16} aria-hidden="true"/>{busy ? 'Starting investigation…' : 'Trace wallet'}</button>
    </div>
    {maxDepth > 1 && <p>Deeper traces fetch additional wallets. Collection pauses every 25 pages for approval.</p>}
  </form>;
}