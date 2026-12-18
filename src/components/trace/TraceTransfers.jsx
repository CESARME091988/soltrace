import { useMemo, useState } from 'react';
import DocTransfers from '@/components/workspace/DocTransfers';
import { short } from '@/lib/trace-model';
import { isDust, poisonLine, transferUsd } from '@/lib/trace-insights';

export default function TraceTransfers({ churnKeys, peers, address, filament, onFilament, onTransfer, onTrace, onClear, labelFor, poisoning, priceFor, solPrice = null, zone = 'utc', replayTime }) {
  const [showPoison, setShowPoison] = useState(false);
  // A transfer under 0.001 SOL moves no meaningful value, so it stays hidden
  // until a reader asks for it. It is never counted as a payment.
  const [showDust, setShowDust] = useState(false);
  const rows = useMemo(() => {
    const list = [];
    for (const [peer, directions] of peers) {
      for (const direction of ['in', 'out']) {
        for (const f of directions[direction]) {
          const row = {
            key: `${f.t.sig}:${f.legIndex ?? list.length}`,
            signature: f.t.sig,
            // The leg's own index inside the transaction is the stable identity.
            legIndex: f.legIndex,
            id: `path:${direction}:${peer}`,
            direction,
            time: f.t.time,
            from: f.a,
            to: f.b,
            token: f.token,
            units: f.units,
            decimals: f.decimals,
            peer,
            warning: poisoning?.hidden.has(f.t.sig) ? 'Lookalike dust transfer (address poisoning). Hidden by default.' : undefined,
            dust: isDust({ units: f.units, token: f.token, decimals: f.decimals }),
          };
          // The same price lookup the timeline uses, so a stablecoin row always
          // carries its dollar value.
          row.churn = churnKeys?.has(row.key);
          row.usd = transferUsd(row, solPrice, priceFor?.(row));
          list.push(row);
        }
      }
    }
    return list.filter(row => !address || row.peer === address).sort((a, b) => b.time - a.time);
  }, [peers, address, poisoning, priceFor, solPrice, churnKeys]);

  const visible = rows.filter(row => (showPoison || !row.warning) && (showDust || !row.dust));
  const poisonHidden = rows.filter(row => row.warning).length;
  const dustHidden = rows.filter(row => row.dust && !row.warning).length;
  const hidden = poisonHidden + dustHidden;

  return <DocTransfers replayTime={replayTime} rows={visible} selected={filament} onSelect={row => { onFilament(row.id); onTransfer?.({ signature: row.signature, legIndex: row.legIndex, from: row.from, to: row.to, units: row.units, token: row.token, direction: row.direction, peer: row.peer }); }} empty="No direct transfers in this trace." labelFor={labelFor} priceFor={priceFor} zone={zone}
    tools={<>
      {address && <span className="doc-count">Filtered to <span className="mono">{short(address)}</span></span>}
      {poisoning?.attempts.length > 0 && <button type="button" aria-pressed={showPoison} onClick={() => setShowPoison(value => !value)}>
        {showPoison ? 'Hide poisoning attempts' : 'Show poisoning attempts'} ({poisoning.attempts.length} dust {poisoning.attempts.length === 1 ? 'transfer' : 'transfers'})
      </button>}
      {dustHidden > 0 && <button type="button" aria-pressed={showDust} onClick={() => setShowDust(value => !value)}>
        {showDust ? 'Hide transfers under 0.001 SOL' : `Show transfers under 0.001 SOL (${dustHidden})`}
      </button>}
      {address && <button type="button" onClick={onClear}>Clear filter</button>}
      {address && onTrace && <button type="button" onClick={() => onTrace(address)}>Trace this address</button>}
    </>}
    footer={(poisonHidden > 0 && !showPoison) || (dustHidden > 0 && !showDust) ? <p className="doc-line">
      {poisonHidden > 0 && !showPoison ? `${poisonLine(poisoning)}. They are address poisoning attempts, not real payments.` : ''}
      {poisonHidden > 0 && !showPoison && dustHidden > 0 && !showDust ? ' ' : ''}
      {dustHidden > 0 && !showDust ? `${dustHidden} transfer${dustHidden === 1 ? '' : 's'} under 0.001 SOL ${dustHidden === 1 ? 'is' : 'are'} hidden.` : ''}
    </p> : null}/>;
}