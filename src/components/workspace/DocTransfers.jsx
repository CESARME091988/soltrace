import { useState } from 'react';
import { formatUnits } from '@/components/Amount';
import { short, tokenName, utc } from '@/lib/trace-model';

const directions = [['in', 'In'], ['out', 'Out']];

export default function DocTransfers({ rows, selected, onSelect, empty = 'No transfers in this trace.', tools, footer, defaults = { in: true, out: true } }) {
  const [shown, setShown] = useState(defaults);
  const [limit, setLimit] = useState(40);
  const visible = rows.filter(row => shown[row.direction]);
  const list = visible.slice(0, limit);
  return <>
    <div className="doc-table-tools">
      <div className="doc-toggle" role="group" aria-label="Transfer direction">
        {directions.map(([key, label]) => <button key={key} type="button" aria-pressed={shown[key]} onClick={() => setShown(value => ({ ...value, [key]: !value[key] }))}>{label}</button>)}
      </div>
      <span className="doc-count">{visible.length} {visible.length === 1 ? 'transfer' : 'transfers'}</span>
      {tools && <div className="doc-tools">{tools}</div>}
    </div>
    {!rows.length ? <p className="doc-line">{empty}</p>
      : !list.length ? <p className="doc-line">No transfers match this filter.</p>
      : <div className="doc-table-wrap">
        <table className="doc-table">
          <caption className="sr-only">Transfers</caption>
          <thead><tr><th scope="col">Time</th><th scope="col">From</th><th scope="col">To</th><th scope="col">Token</th><th scope="col">Amount</th></tr></thead>
          <tbody>
            {list.map(row => <tr key={row.key} data-selected={selected === row.id || undefined} aria-selected={onSelect ? selected === row.id : undefined} tabIndex={onSelect ? 0 : undefined}
              onClick={onSelect ? () => onSelect(row) : undefined}
              onKeyDown={onSelect ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(row); } } : undefined}>
              <td>{row.time ? <time dateTime={new Date(row.time * 1000).toISOString()}>{utc(row.time).replace(' UTC', '')}</time> : 'Time unavailable'}</td>
              <td className="mono" title={row.from}>{short(row.from)}</td>
              <td className="mono" title={row.to}>{short(row.to)}</td>
              <td>{tokenName(row.token)}</td>
              <td className="mono">{formatUnits(row.units, row.decimals)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    {visible.length > limit && <button type="button" className="doc-more" onClick={() => setLimit(value => value + 40)}>Show 40 more ({visible.length - limit} left)</button>}
    {footer}
  </>;
}