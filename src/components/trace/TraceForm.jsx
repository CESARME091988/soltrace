import { Search } from 'lucide-react';
import { canTraceDepth, validWallet, traceDepthLabel, traceDepths as levels, pageBudgets } from '@/lib/trace-model';
import TraceWindow from '@/components/trace/TraceWindow';

// The entity in the stage reacts to every change made here; nothing else listens.
const react = () => window.dispatchEvent(new CustomEvent('soltrace:entity-react'));

export default function TraceForm({ wallet, depth, onDepth, maxDepth, budget, onBudget, notify, onNotify, window, onWindow, onTrace, busy, onFocus }) {
  const maxIndex = levels.findLastIndex(level => canTraceDepth(level, maxDepth));
  const current = Math.max(0, Math.min(depth, maxIndex));
  const disabled = !maxDepth || busy || !validWallet(wallet);
  const depthLabel = traceDepthLabel(levels[current]);
  return <form id="trace-wallet-form" onSubmit={e => { e.preventDefault(); if (!disabled) onTrace(wallet, levels[current]); }}>
    <div className="trace-controls">
      <label>Trace depth <input type="range" min="0" max={Math.max(1, maxIndex)} value={current} disabled={maxIndex < 1} aria-valuetext={depthLabel} onFocus={() => onFocus?.('depth')} onChange={e => { react(); onFocus?.('depth'); onDepth(+e.target.value); }}/>{depthLabel}</label>
      <label>Page budget <select value={budget} onFocus={() => onFocus?.('budget')} onChange={e => { react(); onFocus?.('budget'); onBudget(Number(e.target.value)); }}>{pageBudgets.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
    </div>
    <TraceWindow value={window} onChange={value => { react(); onWindow(value); }} onFocus={() => onFocus?.('window')}/>
    <label className="trace-check"><input type="checkbox" checked={notify} onFocus={() => onFocus?.('notify')} onChange={e => { react(); onFocus?.('notify'); onNotify(e.target.checked); }}/> Email me when the trace finishes</label>
    <button type="submit" className="action trace-wallet-button" disabled={disabled}><Search size={16} aria-hidden="true"/>{busy ? 'Starting investigation…' : 'Trace wallet'}</button>
  </form>;
}