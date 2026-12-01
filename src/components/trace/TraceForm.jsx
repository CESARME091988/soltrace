import { Search } from 'lucide-react';

import { canTraceDepth, short, traceDepthLabel, traceDepths as levels } from '@/lib/trace-model';

export default function TraceForm({ wallet, depth, onDepth, maxDepth, onTrace, busy }) {
  const maxIndex = levels.findLastIndex(level => canTraceDepth(level, maxDepth));
  const current = Math.max(0, Math.min(depth, maxIndex));
  const disabled = !maxDepth || busy || !wallet;
  return <form onSubmit={e => { e.preventDefault(); if (!disabled) onTrace(wallet, levels[current]); }}>
    <p className="trace-target"><span>Address</span><strong className="mono">{wallet ? short(wallet) : 'None yet'}</strong></p>
    {!wallet && <p>Search a Solana address in the top bar to fill this field.</p>}
    <div className="trace-controls">
      <label>Trace depth <input type="range" min="0" max={Math.max(1, maxIndex)} value={current} disabled={maxIndex < 1} aria-valuetext={traceDepthLabel(levels[current])} onChange={e => onDepth(+e.target.value)}/>{traceDepthLabel(levels[current])}</label>
      <button type="submit" className="action" disabled={disabled}><Search size={16} aria-hidden="true"/>{busy ? 'Starting investigation…' : 'Trace wallet'}</button>
    </div>
    {maxDepth > 1 && <p>Deeper traces fetch additional wallets. Collection pauses every 25 pages for approval.</p>}
  </form>;
}