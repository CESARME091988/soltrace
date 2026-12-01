import { useMemo } from 'react';
import DocTransfers from '@/components/workspace/DocTransfers';
import { short } from '@/lib/trace-model';

export default function TraceTransfers({ peers, address, filament, onFilament, onTrace, onClear }) {
  const rows = useMemo(() => {
    const list = [];
    for (const [peer, directions] of peers) {
      for (const direction of ['in', 'out']) {
        for (const f of directions[direction]) {
          list.push({
            key: `${f.t.sig}:${direction}:${f.a}:${f.b}:${f.token}:${f.units}`,
            id: `path:${direction}:${peer}`,
            direction,
            time: f.t.time,
            from: f.a,
            to: f.b,
            token: f.token,
            units: f.units,
            decimals: f.decimals,
            peer,
          });
        }
      }
    }
    return list.filter(row => !address || row.peer === address).sort((a, b) => b.time - a.time);
  }, [peers, address]);

  return <DocTransfers rows={rows} selected={filament} onSelect={row => onFilament(row.id)} empty="No direct transfers in this trace."
    tools={address && <>
      <span className="doc-count">Filtered to <span className="mono">{short(address)}</span></span>
      <button type="button" onClick={onClear}>Clear filter</button>
      {onTrace && <button type="button" onClick={() => onTrace(address)}>Trace this address</button>}
    </>} />;
}