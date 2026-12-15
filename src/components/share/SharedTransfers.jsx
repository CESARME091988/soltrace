import { useMemo, useState } from 'react';
import DocTransfers from '@/components/workspace/DocTransfers';
import { transferUsd } from '@/lib/trace-insights';

// The snapshot's transfers in the document table: sorted, searchable, with the
// USD value the timeline would show, and lookalike dust hidden by default.
export default function SharedTransfers({ wallet, snapshot, solPrice }) {
  const [showPoison, setShowPoison] = useState(false);
  const hidden = useMemo(() => new Set(snapshot.poison.sigs), [snapshot]);
  const rows = useMemo(() => snapshot.transfers.map((transfer, index) => {
    const direction = transfer.to === wallet ? 'in' : 'out';
    const row = {
      key: `${transfer.sig}:${index}`,
      signature: transfer.sig,
      id: `${direction}:${transfer.from}:${transfer.to}`,
      direction,
      time: transfer.t,
      from: transfer.from,
      to: transfer.to,
      token: transfer.token,
      units: transfer.units,
      decimals: transfer.decimals,
      warning: hidden.has(transfer.sig) ? 'Lookalike dust transfer (address poisoning). Hidden by default.' : undefined,
    };
    row.usd = transferUsd(row, solPrice);
    return row;
  }), [snapshot, wallet, solPrice, hidden]);
  const visible = showPoison ? rows : rows.filter(row => !row.warning);
  const count = rows.length - visible.length;
  return <section className="sc-section">
    <h2>Transfers</h2>
    {snapshot.analyzed > snapshot.transfers.length && <p className="sc-meta">Showing the {snapshot.transfers.length} most recent of {snapshot.analyzed} transfers.</p>}
    <DocTransfers rows={visible} showUsd empty="No transfers in this snapshot." zone="utc"
      tools={count > 0 && <button type="button" aria-pressed={showPoison} onClick={() => setShowPoison(value => !value)}>
        {showPoison ? 'Hide poisoning attempts' : `Show poisoning attempts (${count} dust ${count === 1 ? 'transfer' : 'transfers'})`}
      </button>}
      footer={count > 0 && !showPoison ? <p className="doc-line">Lookalike dust transfers from addresses copying a real counterparty are hidden.</p> : null}/>
  </section>;
}