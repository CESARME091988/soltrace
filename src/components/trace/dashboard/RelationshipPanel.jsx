import { useMemo, useState } from 'react';
import { compactUsd, exactUsd, countText } from '@/lib/money-figure';
import { shortAddress } from '@/lib/value-moved-analytics';

const SORTS = [
  ['value', 'Value'],
  ['transfers', 'Transfers'],
  ['transactions', 'Transactions'],
  ['recent', 'Most recent'],
];

const shareText = share => (share == null ? '\u2014' : `${(share * 100).toFixed(1)}%`);

const sortRows = (rows, sort) => {
  const list = [...rows];
  if (sort === 'transfers') return list.sort((a, b) => b.legs - a.legs || b.usd - a.usd);
  if (sort === 'transactions') return list.sort((a, b) => b.signatures - a.signatures || b.usd - a.usd);
  if (sort === 'recent') return list.sort((a, b) => b.last - a.last || b.usd - a.usd);
  return list.sort((a, b) => b.usd - a.usd || b.legs - a.legs);
};

// One side of the financial comparison: ranked counterparties with a shared
// magnitude scale, an Other row that reconciles to the directional total, and
// an in-panel expansion that keeps every wallet reachable.
export default function RelationshipPanel({
  side, title, rows, total, other, selected, onSelect, scaleUsd, priced, basis,
}) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('value');

  const scale = priced ? scaleUsd : Math.max(0, ...rows.map(row => row.legs));
  const widthOf = row => {
    const value = priced ? row.usd : row.legs;
    if (!(scale > 0) || !(value > 0)) return 0;
    return Math.max(1.5, Math.min(100, (value / scale) * 100));
  };
  const amountOf = row => (priced ? compactUsd(row.usd) : `${countText(row.legs)} tx`);
  const exactOf = row => (priced ? exactUsd(row.usd) : `${countText(row.legs)} transfers, unpriced`);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const pool = rows.filter(row => !query
      || String(row.address).toLowerCase().includes(query)
      || String(row.label ?? '').toLowerCase().includes(query));
    return sortRows(pool, sort);
  }, [rows, search, sort]);

  // A selected wallet that sits inside Other is shown for as long as it is
  // selected, without changing the permanent ranking, and Other is reduced by
  // exactly that row so nothing is counted twice.
  const inOther = selected && other ? other.rows.find(row => row.address === selected) : null;
  const revealed = !expanded && inOther ? inOther : null;
  const otherUsd = other ? Math.max(0, other.usd - (revealed?.usd ?? 0)) : 0;
  const otherWallets = other ? Math.max(0, other.wallets - (revealed ? 1 : 0)) : 0;
  const otherShare = other && total > 0 ? otherUsd / total : other?.share ?? null;

  const body = expanded ? visible : rows.slice(0, rows.length - (other?.wallets ?? 0));

  return <section className="fd-panel" aria-label={title}>
    <header className="fd-panel-head">
      <h4>{title}</h4>
      {rows.length > 0 && <button type="button" onClick={() => setExpanded(value => !value)}>
        {expanded ? 'Show top' : `View all ${countText(rows.length)}`}
      </button>}
    </header>

    {expanded && <div className="fd-tools">
      <input value={search} onChange={event => setSearch(event.target.value)}
        placeholder="Search address or entity" aria-label={`Search ${title.toLowerCase()}`}/>
      <select value={sort} onChange={event => setSort(event.target.value)} aria-label={`Sort ${title.toLowerCase()}`}>
        {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>}

    <div className="fd-panel-cols" aria-hidden="true">
      <span>Wallet</span><span /><span>Value</span><span>Share</span>
    </div>

    <div className="fd-rows">
      {body.map(row => <WalletRow key={row.address} row={row} side={side} selected={selected === row.address}
        onSelect={onSelect} width={widthOf(row)} amount={amountOf(row)} exact={exactOf(row)} priced={priced}/>)}

      {revealed && <WalletRow key={`revealed:${revealed.address}`} row={revealed} side={side} selected
        onSelect={onSelect} width={widthOf(revealed)} amount={amountOf(revealed)} exact={exactOf(revealed)} priced={priced}/>}

      {!expanded && otherWallets > 0 && <button type="button" className="fd-row" data-other="true"
        onClick={() => setExpanded(true)} title={`${countText(otherWallets)} more wallets, ${priced ? exactUsd(otherUsd) : 'unpriced'}`}>
        <span className="fd-who"><b>Other {countText(otherWallets)} wallet{otherWallets === 1 ? '' : 's'}</b>
          {other.unpricedLegs > 0 && <code>{countText(other.unpricedLegs)} unpriced legs</code>}</span>
        <span className="fd-bar" data-side={side}><span style={{ width: `${priced && scale > 0 ? Math.max(1.5, Math.min(100, (otherUsd / scale) * 100)) : 0}%` }}/></span>
        <span className="fd-amt">{priced ? compactUsd(otherUsd) : `${countText(other.legs)} tx`}</span>
        <span className="fd-share">{shareText(otherShare)}</span>
      </button>}

      {!body.length && !otherWallets && <p className="fd-empty">No {side === 'in' ? 'incoming' : 'outgoing'} movement in this population.</p>}
      {expanded && !visible.length && <p className="fd-empty">No counterparty matches that search.</p>}
    </div>

    <p className="fd-empty" style={{ paddingTop: 6 }}>
      {priced
        ? `${basis === 'all' ? 'All movements' : 'Round trips excluded'} \u00b7 share of ${side === 'in' ? 'received' : 'sent'} priced value`
        : 'No historical pricing: ranked by transfer count, not by value'}
    </p>
  </section>;
}

function WalletRow({ row, side, selected, onSelect, width, amount, exact, priced }) {
  const name = row.label || shortAddress(row.address);
  return <button type="button" className="fd-row" data-selected={selected || undefined}
    data-bridge={row.bridge || undefined} onClick={() => onSelect(row.address)}
    title={`${row.label ? `${row.label} \u00b7 ` : ''}${row.address}\n${exact}\n${countText(row.legs)} transfers`}
    aria-pressed={selected}>
    <span className="fd-who">
      <b>{name}</b>
      {row.label && <code>{shortAddress(row.address)}</code>}
    </span>
    <span className="fd-bar" data-side={side}><span style={{ width: `${width}%` }}/></span>
    <span className="fd-amt">{amount}</span>
    <span className="fd-share">{shareText(row.share)}</span>
  </button>;
}