import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Address from '@/components/Address';
import LabelBadge from '@/components/trace/LabelBadge';
import { categoryOptions } from '@/lib/entity-labels';
import { formatUsd, amountText, isDust } from '@/lib/trace-insights';
import { short, tokenName } from '@/lib/trace-model';
import { hopChain, hopAddress } from '@/lib/bridge-hops';
import { explorerTxUrl } from '@/lib/cross-chain-config';
import { clockText, dayKey, zoneLabel } from '@/lib/trace-time';
import PriceChip from '@/components/trace/PriceChip';
import { transferLocator } from '@/lib/transfer-identity';
import { onWalletFocus, takeWalletFocus } from '@/lib/workspace-focus';
import '@/components/trace/timeline-zone.css';

// Every time in the timeline is read in the document's chosen zone and carries
// that zone's label, and the list is grouped by date in the same zone.
const dayOf = (seconds, zone) => dayKey(seconds, zone) ?? '';
const timeOf = (seconds, zone) => clockText(seconds, zone);

const emptyEvent = { chain: 'ethereum', at: '', amount_usd: '', token: '', address: '', note: '' };

// A trace can hold thousands of flows; the document stays readable by paging the list.
const PAGE_SIZE = 50;

export default function TraceTimeline({ entries, gaps, largest, events, memos = [], bridges = [], crossChainEntries = [], onAddEvent, onDeleteEvent, labelFor, busy, chips = null, root = '', zone = 'utc' }) {
  const [chain, setChain] = useState('all');
  const [minUsd, setMinUsd] = useState('');
  const [token, setToken] = useState('all');
  const [category, setCategory] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [draft, setDraft] = useState(emptyEvent);
  const [formOpen, setFormOpen] = useState(false);
  const [page, setPage] = useState(0);
  // One counterparty, carried in from the money flow. The filter is a view of
  // the same entries, never a second reading of the chain.
  const [focusWallet, setFocusWallet] = useState('');
  // Transfers under 0.001 SOL move no meaningful value, so they stay out of the
  // list until a reader asks for them. Same threshold as the transfers table.
  const [showDust, setShowDust] = useState(false);

  useEffect(() => onWalletFocus(request => {
    if (request?.module !== 'timeline' || !request.address) return;
    setFocusWallet(request.address);
    setPage(0);
    takeWalletFocus();
  }), []);

  const tokens = useMemo(() => [...new Set([...entries.map(entry => entry.token), ...bridges.map(hop => hop.token)])], [entries, bridges]);
  const largestKeys = useMemo(() => new Set(largest.map(entry => entry.key)), [largest]);

  const filtered = useMemo(() => entries.filter(entry => {
    if (focusWallet && entry.counterparty !== focusWallet) return false;
    if (!showDust && isDust(entry)) return false;
    if (minUsd && (entry.usd == null || entry.usd < Number(minUsd))) return false;
    if (token !== 'all' && entry.token !== token) return false;
    if (category !== 'all' && labelFor(entry.counterparty)?.category !== category) return false;
    const day = dayOf(entry.time, zone);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [entries, focusWallet, showDust, minUsd, token, category, from, to, labelFor, zone]);
  const dustCount = useMemo(() => entries.filter(entry => isDust(entry)).length, [entries]);

  const manual = useMemo(() => events.filter(event => {
    if (focusWallet && event.address !== focusWallet) return false;
    const day = dayOf(Math.floor(new Date(event.at).getTime() / 1000), zone);
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (token !== 'all' && (event.token ?? '') !== token) return false;
    if (category !== 'all') return false;
    return true;
  }), [events, focusWallet, from, to, token, category, zone]);

  // Cross-chain hops sit in the same list as on-chain flows and manual events.
  const bridgeRows = useMemo(() => bridges.filter(hop => {
    if (minUsd) return false;
    if (token !== 'all' && hop.token !== token) return false;
    if (category !== 'all') return false;
    const day = dayOf(hop.time, zone);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [bridges, minUsd, token, category, from, to, zone]);

  const evmRows = useMemo(() => crossChainEntries.filter(entry => {
    const day = dayOf(entry.time, zone);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [crossChainEntries, from, to, zone]);

  // Memos the subject signed itself. A memo can sit in a transaction that moved
  // no token at all, so it is its own row rather than a note on a transfer.
  const memoRows = useMemo(() => memos.filter(memo => {
    if (focusWallet) return false;
    if (minUsd || token !== 'all' || category !== 'all') return false;
    const day = dayOf(memo.time, zone);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [memos, focusWallet, minUsd, token, category, from, to, zone]);

  const rows = useMemo(() => [
    ...(chain === 'evm' ? [] : filtered.map(entry => ({ kind: 'chain', time: entry.time, entry }))),
    ...(chain === 'evm' ? [] : bridgeRows.map(hop => ({ kind: 'bridge', time: hop.time, hop }))),
    ...(chain === 'evm' ? [] : manual.map(event => ({ kind: 'manual', time: Math.floor(new Date(event.at).getTime() / 1000), event }))),
    ...(chain === 'evm' ? [] : memoRows.map(memo => ({ kind: 'memo', time: memo.time, memo }))),
    ...(chain === 'solana' ? [] : evmRows.map(evm => ({ kind: 'evm', time: evm.time, evm }))),
  ].sort((a, b) => b.time - a.time), [filtered, bridgeRows, manual, memoRows, evmRows, chain]);

  useEffect(() => { setPage(0); }, [minUsd, token, category, from, to, chain]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const start = current * PAGE_SIZE;
  const visible = useMemo(() => rows.slice(start, start + PAGE_SIZE), [rows, start]);

  // A date heading opens each run of rows that fall on the same day.
  const displayed = useMemo(() => {
    const out = [];
    visible.forEach((row, index) => {
      const day = dayOf(row.time, zone);
      if (index === 0 || dayOf(visible[index - 1].time, zone) !== day) out.push({ kind: 'day', day, time: row.time, key: `day-${day}` });
      out.push(row);
    });
    return out;
  }, [visible, zone]);

  async function submit(event) {
    event.preventDefault();
    if (!draft.at || !draft.note.trim()) { toast.error('Add a time and a note.'); return; }
    try {
      await onAddEvent({
        chain: draft.chain,
        at: new Date(draft.at).toISOString(),
        amount_usd: draft.amount_usd ? Number(draft.amount_usd) : undefined,
        token: draft.token.trim() || undefined,
        address: draft.address.trim() || undefined,
        note: draft.note.trim(),
      });
      setDraft(emptyEvent);
      setFormOpen(false);
      toast.success('Event added to the timeline.');
    } catch {
      toast.error('The event could not be saved.');
    }
  }

  return <>
    {crossChainEntries.length > 0 && <div className="tl-chips" role="group" aria-label="Chain filter">
      {[['all', 'All chains'], ['solana', 'Solana'], ['evm', 'EVM']].map(([value, label]) => <button key={value} type="button" className="tl-chip" aria-pressed={chain === value} onClick={() => setChain(value)}>{label}</button>)}
    </div>}
    {focusWallet && <div className="tl-chips" role="group" aria-label="Counterparty filter">
      <span className="tl-chip" aria-pressed="true">Counterparty <Address address={focusWallet} chain="Solana"/></span>
      <button type="button" className="st-btn-quiet" onClick={() => setFocusWallet('')}>Clear counterparty</button>
    </div>}
    <div className="tl-filters">
      <label>Min USD <input type="number" min="0" step="1" value={minUsd} onChange={event => setMinUsd(event.target.value)} placeholder="0"/></label>
      <label>Token <select value={token} onChange={event => setToken(event.target.value)}><option value="all">All tokens</option>{tokens.map(item => <option key={item} value={item}>{tokenName(item)}</option>)}</select></label>
      <label>Counterparty label <select value={category} onChange={event => setCategory(event.target.value)}><option value="all">Any label</option>{categoryOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label>From ({zoneLabel(zone)}) <input type="date" value={from} onChange={event => setFrom(event.target.value)}/></label>
      <label>To ({zoneLabel(zone)}) <input type="date" value={to} onChange={event => setTo(event.target.value)}/></label>
      {dustCount > 0 && <button type="button" className="st-btn-quiet" aria-pressed={showDust} onClick={() => setShowDust(value => !value)}>
        {showDust ? 'Hide dust' : `Show dust (${dustCount})`}
      </button>}
      <button type="button" className="st-btn-quiet" onClick={() => { setMinUsd(''); setToken('all'); setCategory('all'); setFrom(''); setTo(''); }}>Clear filters</button>
    </div>

    {gaps.length > 0 && <ul className="tl-gaps">{gaps.map(gap => <li key={gap.key}>{gap.text}</li>)}</ul>}

    <ol className="tl-list">
      {displayed.map(row => row.kind === 'day' ? <li key={row.key} className="tl-day"><span>{row.day} · {zoneLabel(zone)}</span></li> : row.kind === 'chain' ? <li key={row.entry.key} className={largestKeys.has(row.entry.key) ? 'tl-row tl-largest' : 'tl-row'}>
        <div className="tl-when"><time dateTime={new Date(row.entry.time * 1000).toISOString()}>{timeOf(row.entry.time, zone)}</time><span>{dayOf(row.entry.time, zone)}</span></div>
        <div className="tl-what">
          <span className={`tl-dir tl-dir--${row.entry.inbound ? 'in' : 'out'}`}>{row.entry.inbound ? 'In' : 'Out'}</span>
          {/* Same quantity in and out within seconds: a likely pass-through, never
              counted as settlement or as the largest movement. */}
          {row.entry.churn && <span className="tl-dir" title="Roughly the same quantity of this token moved in and out within seconds. Pass-through or flash-loan churn, classified as likely.">pass-through</span>}
          <span className="tl-amount mono">{formatUsd(row.entry.usd)} · {amountText(row.entry.units, row.entry.decimals, row.entry.token)}</span>
          {chips && <PriceChip entry={chips[transferLocator({ signature: row.entry.signature, hopIndex: row.entry.legIndex })]}/>}
          <span className="tl-peer"><Address address={row.entry.counterparty}/><LabelBadge label={row.entry.label}/></span>
          {/* The memo is the transaction's own text, captured when the page was
              read. A trace saved before memos were captured simply has none. */}
          {row.entry.memo && <q className="mono truncate max-w-[22ch] text-[11px] opacity-70" title={`Transaction memo: ${row.entry.memo}`}>{row.entry.memo}</q>}
          <a className="tl-link" href={`https://solscan.io/tx/${row.entry.signature}`} target="_blank" rel="noreferrer">{short(row.entry.signature)} ↗</a>
        </div>
      </li> : row.kind === 'bridge' ? <li key={row.hop.key} className="tl-row tl-bridge">
        <div className="tl-when"><time dateTime={new Date(row.hop.time * 1000).toISOString()}>{timeOf(row.hop.time, zone)}</time><span>{dayOf(row.hop.time, zone)}</span></div>
        <div className="tl-what">
          <span className={`tl-dir tl-dir--${row.hop.direction === 'in' ? 'in' : 'out'}`}>{row.hop.direction === 'in' ? 'In' : 'Out'}</span>
          <span className="tl-bridge-label">Bridge transfer {row.hop.direction === 'in' ? 'received' : 'detected'} · {row.hop.bridgeName}</span>
          <span className="tl-amount mono">{row.hop.direction === 'in' ? 'received' : 'sent'} {amountText(row.hop.units, row.hop.decimals, row.hop.token)}</span>
          {hopChain(row.hop) && <span className="tl-chain">{row.hop.direction === 'in' ? `from ${hopChain(row.hop)}` : `destination ${hopChain(row.hop)}`}</span>}
          {hopAddress(row.hop) && <span className="mono tl-peer">{short(hopAddress(row.hop))}</span>}
          <a className="tl-link" href={row.hop.explorerUrl} target="_blank" rel="noreferrer">{short(row.hop.signature)} ↗</a>
        </div>
      </li> : row.kind === 'evm' ? <li key={row.evm.key} className="tl-row tl-evm">
        <div className="tl-when"><time dateTime={new Date(row.evm.time * 1000).toISOString()}>{timeOf(row.evm.time, zone)}</time><span>{dayOf(row.evm.time, zone)}</span></div>
        <div className="tl-what">
          <span className="xc-chip">{row.evm.chainName}</span>
          <span className="tl-bridge-label">
            {row.evm.kind === 'received' ? `Bridge transfer received (${row.evm.chainName})` : `Sent ${row.evm.amount}`}
          </span>
          {row.evm.kind === 'received' && <span className="tl-amount mono">{row.evm.amount || 'amount pending'}</span>}
          {row.evm.kind === 'sent' && <span className="mono tl-peer">{short(row.evm.from)} → {short(row.evm.to)}</span>}
          {row.evm.label && <span className="tl-chain">{row.evm.label}</span>}
          {row.evm.address && <span className="mono tl-peer">{short(row.evm.address)}</span>}
          {row.evm.hash && <a className="tl-link" href={explorerTxUrl(row.evm.chainId, row.evm.hash)} target="_blank" rel="noreferrer">{short(row.evm.hash)} ↗</a>}
        </div>
      </li> : row.kind === 'memo' ? <li key={`memo-${row.memo.signature}`} className="tl-row tl-manual">
        <div className="tl-when"><time dateTime={new Date(row.memo.time * 1000).toISOString()}>{timeOf(row.memo.time, zone)}</time><span>{dayOf(row.memo.time, zone)}</span></div>
        <div className="tl-what">
          <span className="tl-dir">Memo</span>
          <span className="tl-note">“{row.memo.memo}”</span>
          <a className="tl-link" href={`https://solscan.io/tx/${row.memo.signature}`} target="_blank" rel="noreferrer">{short(row.memo.signature)} ↗</a>
        </div>
      </li> : <li key={row.event.id} className="tl-row tl-manual">
        <div className="tl-when"><time dateTime={row.event.at}>{timeOf(row.time, zone)}</time><span>{dayOf(row.time, zone)}</span></div>
        <div className="tl-what">
          <span className="tl-chain">{row.event.chain}</span>
          {row.event.amount_usd != null && <span className="tl-amount mono">{formatUsd(row.event.amount_usd)}</span>}
          {row.event.token && <span className="mono">{row.event.token}</span>}
          <span className="tl-note">{row.event.note}</span>
          {row.event.address && <span className="mono tl-peer">{row.event.address}</span>}
          <button type="button" className="tl-delete" aria-label="Delete event" onClick={() => onDeleteEvent(row.event.id)}><Trash2 size={13} aria-hidden="true"/></button>
        </div>
      </li>)}
    </ol>
    {rows.length > PAGE_SIZE && <div className="tl-pager">
      <span className="tl-pager-info">Showing {start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} of {rows.length} · page {current + 1} of {pages}</span>
      <div className="tl-pager-actions">
        <button type="button" className="st-btn-quiet" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={14} aria-hidden="true"/> Prev</button>
        <button type="button" className="st-btn-quiet" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next <ChevronRight size={14} aria-hidden="true"/></button>
      </div>
    </div>}
    {!rows.length && <p className="doc-line">No flows match these filters.</p>}

    <div className="tl-add">
      {/* A read-only view has no case file to write to, so the event form is not offered. */}
      {!onAddEvent ? null : !formOpen ? <button type="button" className="st-btn-quiet" onClick={() => setFormOpen(true)}><Plus size={14} aria-hidden="true"/> Add event from another chain</button>
        : <form className="tl-form" onSubmit={submit}>
          <label>Chain <select value={draft.chain} onChange={event => setDraft({ ...draft, chain: event.target.value })}>{['ethereum', 'base', 'arbitrum', 'polygon', 'bnb', 'bitcoin', 'tron', 'solana', 'other'].map(chain => <option key={chain} value={chain}>{chain}</option>)}</select></label>
          <label>Time <input type="datetime-local" value={draft.at} onChange={event => setDraft({ ...draft, at: event.target.value })} required/></label>
          <label>USD <input type="number" min="0" step="0.01" value={draft.amount_usd} onChange={event => setDraft({ ...draft, amount_usd: event.target.value })}/></label>
          <label>Token <input value={draft.token} maxLength={16} onChange={event => setDraft({ ...draft, token: event.target.value })} placeholder="ETH"/></label>
          <label>Address <input value={draft.address} maxLength={120} onChange={event => setDraft({ ...draft, address: event.target.value })} placeholder="Optional"/></label>
          <label className="tl-form-note">Note <input value={draft.note} maxLength={300} onChange={event => setDraft({ ...draft, note: event.target.value })} placeholder="Swapped to ETH on Base" required/></label>
          <div className="tl-form-actions">
            <button type="submit" className="action" disabled={busy}>Add event</button>
            <button type="button" className="st-btn-quiet" onClick={() => setFormOpen(false)}>Cancel</button>
          </div>
        </form>}
    </div>
  </>;
}