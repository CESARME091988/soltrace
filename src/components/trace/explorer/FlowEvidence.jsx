import { compactUsd, countText } from '@/lib/money-figure';
import { shortAddress } from '@/lib/value-moved-analytics';

// The accessible half of the map. Every wallet, connection and grouped member is
// listed here with the identities behind it, so a label the canvas suppressed is
// never evidence a reader cannot reach.
export default function FlowEvidence({ model, selection, onSelect, onPromote, onTrace, onPinWallet, disabled }) {
  const subject = model.plan.subject;
  const labelOf = id => {
    if (subject?.id === id) return 'Subject';
    const known = model.plan.shown.find(node => node.id === id)?.label;
    return known || shortAddress(id);
  };
  const group = selection?.kind === 'group'
    ? model.plan.groups.find(item => item.id === selection.id) ?? null
    : null;

  return <details className="mfx-evidence">
    <summary>
      Evidence list · {countText(model.nodes.length)} wallets · {countText(model.edges.length)} connections
    </summary>

    {group && <div className="mfx-group-detail">
      <h5>{countText(group.wallets)} wallets grouped as {group.id.replace('other:', '')}</h5>
      <p className="mfx-muted">
        {compactUsd(group.usd)} · {countText(group.count)} transfers · {countText(group.transactions)} transactions
        {group.unpriced ? ` · ${countText(group.unpriced)} unpriced legs` : ''}
      </p>
      <ul>
        {group.members.map(address => <li key={address}>
          <button type="button" onClick={() => onSelect({ kind: 'node', id: address })}>{shortAddress(address)}</button>
          <button type="button" className="mfx-promote" onClick={() => onPromote(address)}>Show on map</button>
        </li>)}
      </ul>
    </div>}

    <div className="mfx-evidence-grid">
      <section>
        <h5>Wallets</h5>
        <ul className="mfx-evidence-list">
          {model.nodes.map(node => {
            const active = selection?.kind === 'node' && selection.id === node.id;
            return <li key={node.id}>
              <button type="button" data-active={active} onClick={() => onSelect(active ? null : { kind: 'node', id: node.id })}>
                <span className="mfx-ev-addr">{node.id === subject?.id ? 'Subject' : labelOf(node.id)}</span>
                <span className="mfx-ev-meta">
                  {node.direction === 'bidirectional' ? '⇄' : node.direction === 'in' ? '↓' : node.direction === 'out' ? '↑' : '·'}
                  {' '}{node.totalUsd ? compactUsd(node.totalUsd) : node.unpriced ? 'unpriced' : compactUsd(0)}
                  {' · '}{countText(node.count)} transfers
                  {node.unpriced ? ` · ${countText(node.unpriced)} unpriced` : ''}
                </span>
              </button>
            </li>;
          })}
        </ul>
      </section>

      <section>
        <h5>Connections</h5>
        <ul className="mfx-evidence-list">
          {model.edges.map(edge => {
            const active = selection?.kind === 'edge' && selection.id === edge.id;
            return <li key={edge.id}>
              <button type="button" data-active={active} onClick={() => onSelect(active ? null : { kind: 'edge', id: edge.id, edge })}>
                <span className="mfx-ev-addr">
                  {labelOf(edge.source)} → {labelOf(edge.target)}
                </span>
                <span className="mfx-ev-meta">
                  {edge.usd ? compactUsd(edge.usd) : 'unpriced'} · {countText(edge.count)} transfers · {countText(edge.transactions.size)} transactions
                  {edge.bridge ? ' · bridge' : ''}{edge.program ? ' · program' : ''}
                  {edge.unpriced ? ` · ${countText(edge.unpriced)} unpriced` : ''}
                </span>
              </button>
            </li>;
          })}
        </ul>
      </section>
    </div>

    {selection?.kind === 'node' && selection.id !== subject?.id && <div className="mfx-evidence-actions">
      <button type="button" disabled={disabled} onClick={() => onTrace?.(selection.id)}>Trace this wallet</button>
      <button type="button" disabled={disabled} onClick={() => onPinWallet?.({ address: selection.id })}>Pin wallet</button>
    </div>}
  </details>;
}