import { useState } from 'react';
import { compactUsd, countText } from '@/lib/money-figure';
import { netMagnitude } from '@/lib/net-direction';
import { shortAddress } from '@/lib/value-moved-analytics';

const when = seconds => (seconds ? new Date(seconds * 1000).toISOString().slice(0, 10) : '\u2014');

// The selected counterparty, stated as a financial relationship to the
// investigated subject wallet. Every figure comes from the selector: the two
// sides are transfer legs, the transaction count is the union of the canonical
// transaction identities, and the net is a direction with an absolute magnitude.
export default function SelectedWalletStrip({ detail, wallet, onInspect, onNetwork, onTimeline, onCopy, onClear }) {
  const [open, setOpen] = useState(false);
  if (!detail) return null;
  const name = detail.label || shortAddress(detail.address);

  const relationship = detail.oneSided
    ? `${detail.incoming
      ? `Received ${compactUsd(detail.receivedUsd)} across ${countText(detail.receivedLegs)} transfer${detail.receivedLegs === 1 ? '' : 's'}.`
      : `Sent ${compactUsd(detail.sentUsd)} across ${countText(detail.sentLegs)} transfer${detail.sentLegs === 1 ? '' : 's'}.`} No movement was observed in the other direction in this population.`
    : `Received ${compactUsd(detail.receivedUsd)} across ${countText(detail.receivedLegs)} transfer${detail.receivedLegs === 1 ? '' : 's'} and sent ${compactUsd(detail.sentUsd)} across ${countText(detail.sentLegs)} transfer${detail.sentLegs === 1 ? '' : 's'}. ${detail.direction.label} ${netMagnitude(detail.net)}.`;

  return <section className="fd-strip" aria-label={`Selected wallet ${detail.address}`}>
    <div className="fd-strip-main">
      <h4>{name} <span>{'\u00b7 Selected wallet \u00b7 perspective: the investigated subject'}</span></h4>
      <p>{relationship}</p>
      {detail.unpricedLegs > 0 && <p style={{ marginTop: 4, fontSize: 11.5 }}>
        {countText(detail.unpricedLegs)} leg{detail.unpricedLegs === 1 ? '' : 's'} in this relationship carry no historical price, so the value shown is a
        priced subtotal, not a total.
      </p>}

      {open && <dl style={{ margin: '10px 0 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px 18px', fontSize: 11.5 }}>
        <div><dt style={{ color: 'var(--st-text-3)' }}>Entity</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{detail.label || 'Not recognized'}</dd></div>
        <div><dt style={{ color: 'var(--st-text-3)' }}>Transfers</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{countText(detail.legs)}</dd></div>
        <div><dt style={{ color: 'var(--st-text-3)' }}>Transactions</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{countText(detail.signatures)}</dd></div>
        <div><dt style={{ color: 'var(--st-text-3)' }}>Assets</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{detail.tokens.length ? detail.tokens.join(', ') : '\u2014'}</dd></div>
        <div><dt style={{ color: 'var(--st-text-3)' }}>First observed</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{when(detail.first)}</dd></div>
        <div><dt style={{ color: 'var(--st-text-3)' }}>Last observed</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{when(detail.last)}</dd></div>
        <div><dt style={{ color: 'var(--st-text-3)' }}>Bridge involvement</dt><dd style={{ margin: 0, color: 'var(--st-text)' }}>{detail.bridge ? 'Bridge entity observed' : 'None observed'}</dd></div>
      </dl>}
    </div>

    <div className="fd-strip-actions">
      <button type="button" data-primary="true" onClick={onInspect}>Inspect {countText(detail.legs)} transfers</button>
      <button type="button" onClick={onNetwork}>{'Open in Network \u2192'}</button>
      <button type="button" onClick={() => onTimeline?.(detail.address)}>{'Open Timeline \u2192'}</button>
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? 'Hide details' : 'Details'}</button>
      <button type="button" onClick={() => onCopy?.(detail.address)}>Copy</button>
      <button type="button" onClick={onClear}>Clear</button>
    </div>
  </section>;
}