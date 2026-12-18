import { countText } from '@/lib/money-figure';

// Before pricing, the workspace states what was observed and offers the action.
// No dollar figure is invented: an unpriced investigation has quantities,
// assets, relationships and bridge evidence, and that is what it shows.
export default function UnpricedState({ observed, onPrice, disabled, running, onSection }) {
  const facts = [
    ['Transactions analyzed', observed?.transactions],
    ['Transfer legs', observed?.legs],
    ['Counterparties', observed?.counterparties],
    ['Assets', observed?.assetCount],
    ['Pages retrieved', observed?.pages],
  ].filter(([, value]) => value != null);
  const bridges = observed?.bridges ?? null;
  const assets = observed?.assets ?? [];
  return <div className="fw-unpriced">
    <header>
      <h3>No historical valuation yet</h3>
      <p>The transfers, relationships and bridge evidence below were observed. Dollar figures appear only after the transfers are priced at the moment each one moved.</p>
    </header>
    <dl className="fw-facts">
      {facts.map(([label, value]) => <div key={label}>
        <dt>{label}</dt>
        <dd>{countText(value)}</dd>
      </div>)}
    </dl>
    <div className="fw-unpriced-side">
      {assets.length > 0 && <div className="fw-unpriced-assets">
        <h4>Assets observed</h4>
        <ul>{assets.map(asset => <li key={asset}>{asset}</li>)}</ul>
      </div>}
      {bridges && <p className="fw-bridge-line">
        Bridge evidence: {countText(bridges.detected)} detected · {countText(bridges.resolved)} destination{bridges.resolved === 1 ? '' : 's'} resolved · {countText(bridges.unresolved)} unresolved
      </p>}
      <div className="fw-unpriced-actions">
        {onPrice && <button type="button" className="action" onClick={onPrice} disabled={disabled || running}>{running ? 'Pricing…' : 'Price transfers'}</button>}
        {onSection && <button type="button" className="st-btn-quiet" onClick={() => onSection('transactions')}>View transfers</button>}
      </div>
    </div>
  </div>;
}