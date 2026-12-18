import { useMemo, useState } from 'react';
import { columns, tableRows } from '@/lib/transfer-table';
import { formatUnits } from '@/components/Amount';
import { AMOUNT_UNAVAILABLE, validAmount } from '@/lib/transfer-amount';
import { short, tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';
import LabelBadge from '@/components/trace/LabelBadge';
import PriceChip from '@/components/trace/PriceChip';
import { formatUsd } from '@/lib/trace-insights';
import { knownTag } from '@/lib/known-accounts';

const directions = [['in', 'In'], ['out', 'Out']];

// One transfer's amount and value: the historical priced figure when the run
// reached it, otherwise the same live estimate the timeline uses (a stablecoin
// is $1 per token, SOL uses the current price), so a stablecoin row is never
// blank. "unpriced" only shows when neither lookup knows the value.
function AmountCell({ row, priceFor, zone, plain = false }) {
  const chip = priceFor?.(row);
  // A row whose amount cannot be read says so; the rest of the table stands.
  const amount = validAmount(row) ? formatUnits(String(row.units), row.decimals) : AMOUNT_UNAVAILABLE;
  if (plain) return <td className="mono">{amount}</td>;
  if (chip && chip.c !== 'unpriced') return <td className="mono">{amount}<PriceChip entry={chip} zone={zone}/></td>;
  if (row.usd != null) return <td className="mono">{amount}<span className="vm-chip vm-chip--nearest" title="Estimated with the same live price lookup the timeline uses: a stablecoin is $1 per token, SOL uses the current price.">{formatUsd(row.usd)}</span></td>;
  return <td className="mono">{amount}{chip ? <PriceChip entry={chip} zone={zone}/> : null}</td>;
}

export default function DocTransfers({ rows, selected, onSelect, empty = 'No transfers in this trace.', tools, footer, defaults = { in: true, out: true }, labelFor, priceFor, showUsd = false, zone = 'utc', replayTime }) {
  // The public case file lists USD as its own column; elsewhere the value sits
  // beside the amount as a chip.
  const cols = showUsd ? [...columns.slice(0, 5), ['usd', 'USD'], ...columns.slice(5)] : columns;
  const [shown, setShown] = useState(defaults);
  const [limit, setLimit] = useState(40);
  const [query,setQuery] = useState('');
  const [sort,setSort] = useState({ field:'time', order:-1 });
  const visible = useMemo(() => tableRows(rows,shown,query,sort,zone), [rows,shown,query,sort,zone]);
  function reorder(field) { setSort(prev => ({ field, order:prev.field === field ? -prev.order : field === 'units' ? -1 : 1 })); setLimit(40); }
  const list = visible.slice(0, limit);
  return <>
    <div className="doc-table-tools">
      <div className="doc-toggle" role="group" aria-label="Transfer direction">
        {directions.map(([key, label]) => <button key={key} type="button" aria-pressed={shown[key]} onClick={() => setShown(value => ({ ...value, [key]: !value[key] }))}>{label}</button>)}
      </div>
      <input type="search" aria-label="Search all transfer columns" placeholder="Search all columns…" className="max-w-full rounded border px-2 py-1" value={query} onChange={e => { setQuery(e.target.value); setLimit(40); }}/>
      <span className="doc-count" role="status">{visible.length} {visible.length === 1 ? 'transfer' : 'transfers'}</span>
      {tools && <div className="doc-tools">{tools}</div>}
    </div>
    {!rows.length ? <p className="doc-line">{empty}</p>
      : !list.length ? <p className="doc-line">No transfers match this filter.</p>
      : <div className="doc-table-wrap">
        <table className="doc-table">
          <caption className="sr-only">Transfers</caption>
          <thead><tr>{cols.map(([field,label]) => <th key={field} scope="col" aria-sort={sort.field === field ? (sort.order === 1 ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => reorder(field)} aria-label={`Sort by ${label}`}>{label} {sort.field === field ? (sort.order === 1 ? '↑' : '↓') : '↕'}</button></th>)}</tr></thead>
          <tbody>
            {list.map(row => <tr key={row.key} data-replay-future={(replayTime != null && row.time > replayTime) || undefined} data-selected={selected === row.id || undefined} aria-selected={onSelect ? selected === row.id : undefined} tabIndex={onSelect ? 0 : undefined}
              onClick={onSelect ? () => onSelect(row) : undefined}
              onKeyDown={onSelect ? event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelect(row); } } : undefined}>
              <td>{row.warning && <span className="row-warn" title={row.warning} aria-label={row.warning}>⚠</span>}{row.time ? <time dateTime={new Date(row.time * 1000).toISOString()}>{timeText(row.time, zone)}</time> : 'Time unavailable'}</td>
              <td className="mono" title={row.from}>{short(row.from)}{labelFor?.(row.from) ? <LabelBadge label={labelFor(row.from)}/> : knownTag(row.from) && <span className="known-tag">{knownTag(row.from)}</span>}</td>
              <td className="mono" title={row.to}>{short(row.to)}{labelFor?.(row.to) ? <LabelBadge label={labelFor(row.to)}/> : knownTag(row.to) && <span className="known-tag">{knownTag(row.to)}</span>}</td>
              <td>{tokenName(row.token)}{row.churn && <span className="vm-badge vm-badge--churn" title="Likely pass-through, not a verified loan">Flash loan / churn</span>}</td>
              <AmountCell row={row} priceFor={priceFor} zone={zone} plain={showUsd}/>
              {showUsd && <td className="mono">{formatUsd(row.usd)}</td>}
              <td>{row.signature ? <a href={`https://solscan.io/tx/${encodeURIComponent(row.signature)}`} target="_blank" rel="noreferrer" className="underline" title={row.signature} aria-label={`Open transaction ${row.signature} on Solscan`} onClick={event => event.stopPropagation()}>Solscan ↗</a> : 'Unavailable'}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    {visible.length > limit && <button type="button" className="doc-more" onClick={() => setLimit(value => value + 40)}>Show 40 more ({visible.length - limit} left)</button>}
    {footer}
  </>;
}