import { money } from '@/lib/overview-model';
import { count } from '@/lib/count-format';

// Incoming against outgoing, the net, and where value was classified as leaving.
// The dollar figures are historical values at the time each transfer moved; the
// coverage line says how much of the evidence could be priced at all.
export default function ValueMovementChart({ value, onEvidence }) {
  const { received, sent, net, exchanges, bridges, coverage, coverageText, pricedCount, unpricedCount, stateLabel } = value;
  const scale = Math.max(received ?? 0, sent ?? 0, 1);
  const width = amount => `${Math.max(amount > 0 ? 2 : 0, (amount / scale) * 100)}%`;
  const known = received !== null || sent !== null;
  return <section className="ov-panel ov-value" aria-label="Value movement">
    <header>
      <h3>Value movement</h3>
      <button type="button" onClick={onEvidence}>Evidence</button>
    </header>
    {known ? <>
      <div className="ov-bars">
        <div className="ov-bar-row">
          <span className="ov-bar-label">In</span>
          <div className="ov-bar-track"><i data-dir="in" style={{ width: width(received ?? 0) }}/></div>
          <span className="ov-bar-value mono">{received === null ? '—' : money(received)}</span>
        </div>
        <div className="ov-bar-row">
          <span className="ov-bar-label">Out</span>
          <div className="ov-bar-track"><i data-dir="out" style={{ width: width(sent ?? 0) }}/></div>
          <span className="ov-bar-value mono">{sent === null ? '—' : money(sent)}</span>
        </div>
      </div>
      {net !== null && <p className="ov-net" data-flow={net >= 0 ? 'out' : 'in'}>
        Net {net >= 0 ? 'outflow' : 'inflow'} <b className="mono">{money(Math.abs(net))}</b>
      </p>}
      <dl className="ov-exits">
        <div><dt>To exchanges</dt><dd className="mono">{exchanges === null ? '—' : money(exchanges)}</dd></div>
        <div><dt>To bridges</dt><dd className="mono">{bridges === null ? '—' : money(bridges)}</dd></div>
      </dl>
      <div className="ov-coverage">
        <span>{stateLabel ?? 'No pricing yet'}</span>
        {/* The share keeps its decimals: an unpriced leg never reads as 100%. */}
        <span>{coverageText ? `${coverageText} priced` : '—'}</span>
        <span className="ov-meter" aria-hidden="true"><i style={{ width: `${coverage ?? 0}%` }}/></span>
        <span className="mono">{count(pricedCount)} of {count(pricedCount + unpricedCount)} evaluated</span>
      </div>
    </> : <p className="ov-empty">No transfer has been priced yet. The dollar figures appear once pricing runs on this investigation.</p>}
  </section>;
}