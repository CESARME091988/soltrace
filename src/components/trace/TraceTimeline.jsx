import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Address from '@/components/Address';
import LabelBadge from '@/components/trace/LabelBadge';
import { categoryOptions } from '@/lib/entity-labels';
import { formatUsd, amountText } from '@/lib/trace-insights';
import { short, tokenName } from '@/lib/trace-model';
import { hopChain, hopAddress } from '@/lib/bridge-hops';
import { explorerTxUrl } from '@/lib/cross-chain-config';
import PriceChip from '@/components/trace/PriceChip';

const localDate = seconds => new Date(seconds * 1000).toLocaleDateString('en-CA');
const localTime = seconds => new Date(seconds * 1000).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });

const emptyEvent = { chain: 'ethereum', at: '', amount_usd: '', token: '', address: '', note: '' };

// A trace can hold thousands of flows; the document stays readable by paging the list.
const PAGE_SIZE = 50;

export default function TraceTimeline({ entries, gaps, largest, events, bridges = [], crossChainEntries = [], onAddEvent, onDeleteEvent, labelFor, busy, chips = null, root = '' }) {
  const [chain, setChain] = useState('all');
  const [minUsd, setMinUsd] = useState('');
  const [token, setToken] = useState('all');
  const [category, setCategory] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [draft, setDraft] = useState(emptyEvent);
  const [formOpen, setFormOpen] = useState(false);
  const [page, setPage] = useState(0);

  const tokens = useMemo(() => [...new Set([...entries.map(entry => entry.token), ...bridges.map(hop => hop.token)])], [entries, bridges]);
  const largestKeys = useMemo(() => new Set(largest.map(entry => entry.key)), [largest]);

  const filtered = useMemo(() => entries.filter(entry => {
    if (minUsd && (entry.usd == null || entry.usd < Number(minUsd))) return false;
    if (token !== 'all' && entry.token !== token) return false;
    if (category !== 'all' && labelFor(entry.counterparty)?.category !== category) return false;
    const day = localDate(entry.time);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [entries, minUsd, token, category, from, to, labelFor]);

  const manual = useMemo(() => events.filter(event => {
    const day = new Date(event.at).toLocaleDateString('en-CA');
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (token !== 'all' && (event.token ?? '') !== token) return false;
    if (category !== 'all') return false;
    return true;
  }), [events, from, to, token, category]);

  // Cross-chain hops sit in the same list as on-chain flows and manual events.
  const bridgeRows = useMemo(() => bridges.filter(hop => {
    if (minUsd) return false;
    if (token !== 'all' && hop.token !== token) return false;
    if (category !== 'all') return false;
    const day = localDate(hop.time);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [bridges, minUsd, token, category, from, to]);

  const evmRows = useMemo(() => crossChainEntries.filter(entry => {
    const day = localDate(entry.time);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }), [crossChainEntries, from, to]);

  const rows = useMemo(() => [
    ...(chain === 'evm' ? [] : filtered.map(entry => ({ kind: 'chain', time: entry.time, entry }))),
    ...(chain === 'evm' ? [] : bridgeRows.map(hop => ({ kind: 'bridge', time: hop.time, hop }))),
    ...(chain === 'evm' ? [] : manual.map(event => ({ kind: 'manual', time: Math.floor(new Date(event.at).getTime() / 1000), event }))),
    ...(chain === 'solana' ? [] : evmRows.map(evm => ({ kind: 'evm', time: evm.time, evm }))),
  ].sort((a, b) => b.time - a.time), [filtered, bridgeRows, manual, evmRows, chain]);

  useEffect(() => { setPage(0); }, [minUsd, token, category, from, to, chain]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const start = current * PAGE_SIZE;
  const visible = useMemo(() => rows.slice(start, start + PAGE_SIZE), [rows, start]);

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
    <div className="tl-filters">
      <label>Min USD <input type="number" min="0" step="1" value={minUsd} onChange={event => setMinUsd(event.target.value)} placeholder="0"/></label>
      <label>Token <select value={token} onChange={event => setToken(event.target.value)}><option value="all">All tokens</option>{tokens.map(item => <option key={item} value={item}>{tokenName(item)}</option>)}</select></label>
      <label>Counterparty label <select value={category} onChange={event => setCategory(event.target.value)}><option value="all">Any label</option>{categoryOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label>From <input type="date" value={from} onChange={event => setFrom(event.target.value)}/></label>
      <label>To <input type="date" value={to} onChange={event => setTo(event.target.value)}/></label>
      <button type="button" className="st-btn-quiet" onClick={() => { setMinUsd(''); setToken('all'); setCategory('all'); setFrom(''); setTo(''); }}>Clear filters</button>
    </div>

    {gaps.length > 0 && <ul className="tl-gaps">{gaps.map(gap => <li key={gap.key}>{gap.text}</li>)}</ul>}

    <ol className="tl-list">
      {visible.map(row => row.kind === 'chain' ? <li key={row.entry.key} className={largestKeys.has(row.entry.key) ? 'tl-row tl-largest' : 'tl-row'}>
        <div className="tl-when"><time dateTime={new Date(row.entry.time * 1000).toISOString()}>{localTime(row.entry.time)}</time><span>{localDate(row.entry.time)}</span></div>
        <div className="tl-what">
          <span className={`tl-dir tl-dir--${row.entry.inbound ? 'in' : 'out'}`}>{row.entry.inbound ? 'In' : 'Out'}</span>
          <span className="tl-amount mono">{formatUsd(row.entry.usd)} · {amountText(row.entry.units, row.entry.decimals, row.entry.token)}</span>
          {chips && <PriceChip entry={chips[`${row.entry.signature}|${row.entry.inbound ? row.entry.counterparty : root}|${row.entry.inbound ? root : row.entry.counterparty}`]}/>}
          <span className="tl-peer"><Address address={row.entry.counterparty}/><LabelBadge label={row.entry.label}/></span>
          <a className="tl-link" href={`https://solscan.io/tx/${row.entry.signature}`} target="_blank" rel="noreferrer">{short(row.entry.signature)} ↗</a>
        </div>
      </li> : row.kind === 'bridge' ? <li key={row.hop.key} className="tl-row tl-bridge">
        <div className="tl-when"><time dateTime={new Date(row.hop.time * 1000).toISOString()}>{localTime(row.hop.time)}</time><span>{localDate(row.hop.time)}</span></div>
        <div className="tl-what">
          <span className={`tl-dir tl-dir--${row.hop.direction === 'in' ? 'in' : 'out'}`}>{row.hop.direction === 'in' ? 'In' : 'Out'}</span>
          <span className="tl-bridge-label">Bridge transfer {row.hop.direction === 'in' ? 'received' : 'detected'} · {row.hop.bridgeName}</span>
          <span className="tl-amount mono">{row.hop.direction === 'in' ? 'received' : 'sent'} {amountText(row.hop.units, row.hop.decimals, row.hop.token)}</span>
          {hopChain(row.hop) && <span className="tl-chain">{row.hop.direction === 'in' ? `from ${hopChain(row.hop)}` : `destination ${hopChain(row.hop)}`}</span>}
          {hopAddress(row.hop) && <span className="mono tl-peer">{short(hopAddress(row.hop))}</span>}
          <a className="tl-link" href={row.hop.explorerUrl} target="_blank" rel="noreferrer">{short(row.hop.signature)} ↗</a>
        </div>
      </li> : row.kind === 'evm' ? <li key={row.evm.key} className="tl-row tl-evm">
        <div className="tl-when"><time dateTime={new Date(row.evm.time * 1000).toISOString()}>{localTime(row.evm.time)}</time><span>{localDate(row.evm.time)}</span></div>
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
      </li> : <li key={row.event.id} className="tl-row tl-manual">
        <div className="tl-when"><time dateTime={row.event.at}>{localTime(row.time)}</time><span>{localDate(row.time)}</span></div>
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
      {!formOpen ? <button type="button" className="st-btn-quiet" onClick={() => setFormOpen(true)}><Plus size={14} aria-hidden="true"/> Add event from another chain</button>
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