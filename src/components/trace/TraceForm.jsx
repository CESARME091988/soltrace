import { Search } from 'lucide-react';
import { canTraceDepth, validWallet, traceDepthLabel, traceDepths as levels, pageBudgets, budgetLabel } from '@/lib/trace-model';
import TraceWindow from '@/components/trace/TraceWindow';

export default function TraceForm({ wallet, depth, onDepth, maxDepth, budget, onBudget, notify, onNotify, window, onWindow, onTrace, busy }) {
  const maxIndex = levels.findLastIndex(level => canTraceDepth(level, maxDepth));
  const current = Math.max(0, Math.min(depth, maxIndex));
  const disabled = !maxDepth || busy || !validWallet(wallet);
  return <form id="trace-wallet-form" onSubmit={e => { e.preventDefault(); if (!disabled) onTrace(wallet, levels[current]); }}>
    <div className="trace-controls">
      <label>Trace depth <input type="range" min="0" max={Math.max(1, maxIndex)} value={current} disabled={maxIndex < 1} aria-valuetext={traceDepthLabel(levels[current])} onChange={e => onDepth(+e.target.value)}/>{traceDepthLabel(levels[current])}</label>
      <label>Page budget <select value={budget} onChange={e => onBudget(Number(e.target.value))}>{pageBudgets.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <button type="submit" className="action" disabled={disabled}><Search size={16} aria-hidden="true"/>{busy ? 'Starting investigation…' : 'Trace wallet'}</button>
    </div>
    <TraceWindow value={window} onChange={onWindow}/>
    <label className="trace-check"><input type="checkbox" checked={notify} onChange={e => onNotify(e.target.checked)}/> Email me when the trace finishes</label>
    <p>Runs as a background job at {traceDepthLabel(levels[current])} with a {budgetLabel(budget).toLowerCase()} budget. It pauses at the budget instead of asking for approval every 25 pages, and keeps its place if you leave.</p>
  </form>;
}