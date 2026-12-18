import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { toast } from 'sonner';
import { exportValueMovedCsv, listPricedTransfers } from '@/lib/value-moved';
import { downloadCsv } from '@/lib/value-moved-client';
import { PRICE_ATTRIBUTION, PRICE_SOURCE_LABELS } from '@/lib/value-moved-config';
import { formatUsd } from '@/lib/trace-insights';
import { rowPrice, rowValue } from '@/lib/priced-row-figures';
import { short, tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';
import '@/components/trace/value-moved.css';

const amountText = row => `${(Number(row.amount) || 0).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${row.symbol || tokenName(row.mint)}`;

// A row with no historical price point has no dollar figure. It is never valued
// from the token's intended peg: that would be an estimate, not evidence.
const priceOf = rowPrice;
const valueOf = rowValue;

const FOOTERS = {
  value: 'sorted by USD value, highest first',
  time: 'sorted by time, newest first',
  token: 'sorted by token, highest value first',
};

// Every priced transfer, paged and filtered on the server.
// `pricedApi` reads the same rows through a published copy, so a viewer sees the
// table the owner sees without access to the owner's investigation record. It is
// passed in rather than imported, so this table stays free of publication code.
export default function PricedTransfersTable({ churnKeys, investigationId, pricedApi, groupFilter, onClearGroup, onFocusWallet, wallet, zone = 'utc', defaultHideChurn = false, replayTime }) {
  const list = useServerFn(pricedApi?.list ?? listPricedTransfers);
  const exportCsv = useServerFn(pricedApi?.exportCsv ?? exportValueMovedCsv);
  const scope = pricedApi?.scope ?? { investigationId };
  const [confidence, setConfidence] = useState('all');
  const [sort, setSort] = useState('value');
  const [token, setToken] = useState('all');
  const [minUsd, setMinUsd] = useState('');
  const [direction, setDirection] = useState('all');
  const [hideChurn, setHideChurn] = useState(defaultHideChurn);
  const [stack, setStack] = useState([]);
  const [busy, setBusy] = useState(false);
  const cursor = stack.length ? stack[stack.length - 1] : undefined;
  const addresses = groupFilter?.addresses ?? null;

  // A different counterparty, or a different movement basis, is a different
  // question: the page stack starts again so a page from the previous selection
  // can never appear as this one's evidence.
  useEffect(() => { setStack([]); }, [groupFilter?.id]);

  const query = useQuery({
    queryKey: ['priced-transfers', scope.id ?? investigationId, confidence, sort, token, minUsd, direction, hideChurn, groupFilter?.id ?? 'all', cursor ?? 'first'],
    queryFn: () => list({ data: { ...scope, confidence, sort, token, minUsd: Number(minUsd) || 0, direction, hideChurn, addresses: addresses ?? undefined, cursor } }),
    retry: false,
    // The rows on screen stay while the next filter's results load.
    placeholderData: keepPreviousData,
  });

  async function download() {
    setBusy(true);
    try {
      const result = await exportCsv({ data: scope });
      downloadCsv(result.csv);
      toast.success(`Exported ${result.count} transfers.`);
    } catch {
      toast.error('The CSV could not be built.');
    } finally {
      setBusy(false);
    }
  }

  // Any filter change starts again at the first page.
  function change(setter) {
    return event => {
      setter(event.target.type === 'checkbox' ? event.target.checked : event.target.value);
      setStack([]);
    };
  }

  const rows = query.data?.items ?? [];
  const tokens = query.data?.tokens ?? [];

  return <section aria-label="Priced transfers">
    <div className="vm-table-tools">
      <label>Token
        <select value={token} onChange={change(setToken)}>
          <option value="all">All tokens</option>
          {tokens.map(entry => <option key={entry.symbol} value={entry.symbol}>{entry.symbol} ({entry.count})</option>)}
        </select>
      </label>
      <label>Min USD
        <input type="number" min="0" step="100" placeholder="0" value={minUsd} onChange={change(setMinUsd)} />
      </label>
      <label>Direction
        <select value={direction} onChange={change(setDirection)}>
          <option value="all">In and out</option>
          <option value="out">Outgoing</option>
          <option value="in">Incoming</option>
        </select>
      </label>
      <label>Confidence
        <select value={confidence} onChange={change(setConfidence)}>
          <option value="all">All</option>
          <option value="exact">Exact</option>
          <option value="nearest">Nearest</option>
          <option value="unpriced">Unpriced</option>
        </select>
      </label>
      <label className="vm-check">
        <input type="checkbox" checked={hideChurn} onChange={change(setHideChurn)} />
        Hide churn
      </label>
      <div className="vm-sort" role="group" aria-label="Sort priced transfers">
        {['value', 'time', 'token'].map(option => <button
          key={option}
          type="button"
          className="st-btn-quiet"
          aria-pressed={sort === option}
          onClick={() => { setSort(option); setStack([]); }}
        >By {option}</button>)}
      </div>
      <button type="button" className="st-btn-quiet" onClick={download} disabled={busy}><Download size={13} aria-hidden="true"/> {busy ? 'Building CSV…' : 'Export CSV'}</button>
    </div>

    {groupFilter && <p className="vm-filter-chip">
      <span>
        Counterparty: <b>{groupFilter.label}</b>
        {groupFilter.transfers > 0 && ` \u00b7 ${groupFilter.transfers} subject transfer${groupFilter.transfers === 1 ? '' : 's'}`}
        {groupFilter.unpriced > 0 && ` \u00b7 ${groupFilter.unpriced} unpriced, carried in the route map only`}
      </span>
      <button type="button" onClick={onClearGroup} aria-label="Clear counterparty filter"><X size={12} aria-hidden="true"/></button>
    </p>}

    {query.isPending ? <p className="doc-line">Loading priced transfers…</p>
      : query.isError ? <p className="doc-line">Priced transfers could not be loaded.</p>
        : !rows.length && !query.isFetching ? <p className="doc-line">No priced transfers match this filter.</p>
          : <div className="doc-table-wrap">
            <table className="doc-table">
              <caption className="sr-only">Priced transfers</caption>
              <thead><tr>
                <th scope="col">Time</th>
                <th scope="col">Asset</th>
                                 <th scope="col">Amount</th>
                                 <th scope="col">Price at block time</th>
                                 <th scope="col">USD value</th>
                                 <th scope="col">Churn tag</th>
                                 <th scope="col">Source</th>
                                 <th scope="col">Confidence</th>
                <th scope="col">From</th>
                <th scope="col">To</th>
                <th scope="col">Transaction</th>
              </tr></thead>
              <tbody>
                {rows.map(row => {
                  // The row opens the money flow on the wallet on the other side
                  // of the transfer, the same way a top wallet card does.
                  const peer = row.from_address === wallet ? row.to_address : row.from_address;
                  return <tr key={row.id} data-replay-future={(replayTime != null && row.block_time > replayTime) || undefined} className="vm-row" onClick={() => peer && onFocusWallet?.(peer)}
                    title={peer ? `Focus ${peer} in the money flow` : undefined}>
                  <td>{row.block_time ? <time dateTime={new Date(row.block_time * 1000).toISOString()}>{timeText(row.block_time, zone)}</time> : 'Time unavailable'}</td>
                  <td>{row.symbol || tokenName(row.mint)}</td>
                  <td className="mono">{amountText(row)}</td>
                  <td className="mono" title={PRICE_SOURCE_LABELS[row.source] ?? undefined}>{formatUsd(priceOf(row))}</td>
                  <td className="mono">{formatUsd(valueOf(row))}</td>
                  <td>{row.churn || churnKeys?.has(`${row.signature}:${row.hop_index}`) ? <span className="vm-badge vm-badge--churn">Flash loan / churn</span> : '—'}</td>
                  <td>{PRICE_SOURCE_LABELS[row.source] ?? row.source ?? '—'}</td>
                  <td><span className={`vm-badge vm-badge--${row.confidence}`}>{row.confidence}</span>{row.note ? <span className="sr-only"> {row.note}</span> : null}</td>
                  <td className="mono" title={`${row.from_address || ''} · focus on graph`}>
                    <button type="button" className="vm-addr" onClick={event => { event.stopPropagation(); onFocusWallet?.(row.from_address); }}>{short(row.from_address || '')}</button>
                  </td>
                  <td className="mono" title={`${row.to_address || ''} · focus on graph`}>
                    <button type="button" className="vm-addr" onClick={event => { event.stopPropagation(); onFocusWallet?.(row.to_address); }}>{short(row.to_address || '')}</button>
                  </td>
                  <td>{row.signature ? <a href={`https://solscan.io/tx/${encodeURIComponent(row.signature)}`} target="_blank" rel="noreferrer" className="underline" title={row.signature} onClick={event => event.stopPropagation()}>Solscan ↗</a> : 'Unavailable'}</td>
                </tr>;
                })}
              </tbody>
            </table>
          </div>}

    <div className="vm-pager">
      <span>{query.data?.total ?? rows.length} row{(query.data?.total ?? rows.length) === 1 ? '' : 's'} · {FOOTERS[sort]}{query.isFetching && !query.isPending ? ' · updating…' : ''}</span>
      <span className="vm-sort">
        <button type="button" className="st-btn-quiet" disabled={!stack.length} onClick={() => setStack(current => current.slice(0, -1))}><ChevronLeft size={13} aria-hidden="true"/> Prev</button>
        <button type="button" className="st-btn-quiet" disabled={!query.data?.has_more} onClick={() => setStack(current => [...current, query.data.next_cursor])}>Next <ChevronRight size={13} aria-hidden="true"/></button>
      </span>
    </div>

    <p className="vm-attribution"><a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a> · exact = price point within the hour, nearest = closest published point, unpriced = no price data for that time. Flash loan / churn indicates likely pass-through activity, including same-asset inflows and outflows that balance within about 2% in one transaction, even across different wallets. It does not prove a loan. Churn legs stay out of the exit totals.</p>
  </section>;
}