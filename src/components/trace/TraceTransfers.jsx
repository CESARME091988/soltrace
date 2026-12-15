import { useMemo, useState } from 'react';
import DocTransfers from '@/components/workspace/DocTransfers';
import { short } from '@/lib/trace-model';
import { poisonLine } from '@/lib/trace-insights';

export default function TraceTransfers({ peers, address, filament, onFilament, onTrace, onClear, labelFor, poisoning, priceFor, zone = 'utc' }) {
  const [showPoison, setShowPoison] = useState(false);
  const rows = useMemo(() => {
    const list = [];
    for (const [peer, directions] of peers) {
      for (const direction of ['in', 'out']) {
        for (const f of directions[direction]) {
          list.push({
            key: `${f.t.sig}:${list.length}`,
            signature: f.t.sig,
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
          });
        }
      }
    }
    return list.filter(row => !address || row.peer === address).sort((a, b) => b.time - a.time);
  }, [peers, address, poisoning]);

  const visible = showPoison ? rows : rows.filter(row => !row.warning);
  const hidden = rows.length - visible.length;

  return <DocTransfers rows={visible} selected={filament} onSelect={row => onFilament(row.id)} empty="No direct transfers in this trace." labelFor={labelFor} priceFor={priceFor} zone={zone}
    tools={<>
      {address && <span className="doc-count">Filtered to <span className="mono">{short(address)}</span></span>}
      {poisoning?.attempts.length > 0 && <button type="button" aria-pressed={showPoison} onClick={() => setShowPoison(value => !value)}>
        {showPoison ? 'Hide poisoning attempts' : 'Show poisoning attempts'} ({poisoning.attempts.length} dust {poisoning.attempts.length === 1 ? 'transfer' : 'transfers'})
      </button>}
      {address && <button type="button" onClick={onClear}>Clear filter</button>}
      {address && onTrace && <button type="button" onClick={() => onTrace(address)}>Trace this address</button>}
    </>}
    footer={hidden > 0 && !showPoison ? <p className="doc-line">{poisonLine(poisoning)}. They are address poisoning attempts, not real payments.</p> : null}/>;
}