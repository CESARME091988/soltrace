import { useState } from 'react';
import { amountText } from '@/lib/transfer-amount';
import { short, tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';
import LabelBadge from '@/components/trace/LabelBadge';
import PriceChip from '@/components/trace/PriceChip';
import '@/components/trace/phase2.css';

const PAGE = 12;

function LegButton({ item, wallet, active, onSelect }) {
  return <button type="button" className="tx-leg" aria-pressed={active} onClick={() => onSelect(item.id)}>
    <span className="mono">#{item.index} {short(item.from)} → {short(item.to)}</span>
    <span className="mono">{amountText(item)}</span>
    <span>{item.to === wallet ? 'in' : 'out'}</span>
  </button>;
}

// One transaction, one selected transfer inside it. Every fact printed here is
// read from the retrieved transaction; the related legs are all of them, never a
// truncated list. When the evidence cannot identify a single transfer, the panel
// asks which one to inspect instead of choosing for the reader.
export default function TraceTransactionPanel({ wallet, transaction, legs, leg, ambiguous, chip, labelFor, bridged, zone = 'utc', onClose, onSelectLeg, onFocusWallet, onSection, onTrace, onPin }) {
  const [explain, setExplain] = useState(null);
  const [all, setAll] = useState(false);
  if (!transaction) return null;

  if (!leg) return <section className="tx-panel" aria-label="Choose a transfer">
    <div className="tx-head">
      <h2>Which transfer?</h2>
      <button type="button" onClick={onClose}>Return to previous context</button>
    </div>
    <p className="tx-explain">
      {ambiguous
        ? 'This transaction carries more than one transfer with the same endpoints and amount, so the one you asked for cannot be told apart. Choose the transfer you want to inspect.'
        : 'That transfer is not part of this transaction any more. Choose the one you want to inspect.'}
    </p>
    <div className="tx-legs">
      {legs.map(item => <LegButton key={item.id} item={item} wallet={wallet} active={false} onSelect={onSelectLeg}/>)}
    </div>
  </section>;

  const hops = (bridged ?? []).filter(item => item.signature === transaction.sig);
  const programs = transaction.programs ?? [];
  const inbound = leg.to === wallet;
  const counterparty = inbound ? leg.from : leg.to;
  const label = labelFor?.(counterparty);
  const priced = chip && chip.c !== 'unpriced';
  const shown = all ? legs : legs.slice(0, PAGE);

  return <section className="tx-panel" aria-label="Selected transaction">
    <div className="tx-head">
      <h2>Selected transaction</h2>
      <button type="button" onClick={onClose}>Return to previous context</button>
    </div>
    <dl className="tx-facts">
      <div><dt>Signature</dt><dd className="mono">{transaction.sig}</dd></div>
      <div><dt>Transfer</dt><dd>#{leg.index} of {legs.length} in this transaction</dd></div>
      <div><dt>Timestamp</dt><dd>{timeText(transaction.time, zone)} <span className="mono">({zone === 'utc' ? 'UTC' : 'local'})</span></dd></div>
      <div><dt>Status</dt><dd>{transaction.failed ? 'Failed on chain' : 'Finalized'}</dd></div>
      <div><dt>Sender</dt><dd className="mono">{short(leg.from)} {labelFor?.(leg.from) && <LabelBadge label={labelFor(leg.from)}/>}</dd></div>
      <div><dt>Receiver</dt><dd className="mono">{short(leg.to)} {labelFor?.(leg.to) && <LabelBadge label={labelFor(leg.to)}/>}</dd></div>
      <div><dt>Direction</dt><dd>{inbound ? 'Inbound to the investigated wallet' : 'Outbound from the investigated wallet'}</dd></div>
      <div><dt>Token</dt><dd>{tokenName(leg.token)} <span className="mono">{leg.token === 'SOL' ? '(native SOL)' : leg.token}</span></dd></div>
      <div><dt>Amount</dt><dd className="mono">{amountText(leg)}</dd></div>
      <div><dt>Historical value</dt><dd>{priced ? <PriceChip entry={chip} zone={zone}/> : <span className="mono">no price point for this time</span>}</dd></div>
      <div><dt>Counterparty label</dt><dd>{label ? `${label.entity} · ${label.category}` : 'No label in the public table or your private labels'}</dd></div>
      <div><dt>Bridge activity</dt><dd>{hops.length ? hops.map(item => `${item.bridge?.name ?? 'bridge'}${item.crossChain?.dest ? ` → ${item.crossChain.dest.chainName}` : ' (destination unresolved)'}`).join(', ') : 'No bridge program invoked in this transaction'}</dd></div>
      <div><dt>Programs invoked</dt><dd className="mono">{programs.length ? programs.map(program => short(program)).join(', ') : 'None recorded'}</dd></div>
    </dl>

    {explain === 'tx' && <p className="tx-explain">
      {transaction.failed ? 'This transaction failed on chain, so its transfers did not settle.' : 'This transaction settled on chain.'} It moves {amountText(leg)} {inbound ? `from ${short(leg.from)} to the investigated wallet` : `from the investigated wallet to ${short(leg.to)}`}, in a transaction with {legs.length} transfer {legs.length === 1 ? 'leg' : 'legs'}. {label ? `${short(counterparty)} appears in the label table as ${label.entity}.` : `${short(counterparty)} carries no label, so what it is remains unknown.`} {priced ? `Its dollar value uses the ${chip.c} price point for that time, not today's price.` : 'No historical price point exists for that time, so no dollar value is claimed.'} {hops.length ? 'A bridge program is invoked in this transaction; an arrival on the other chain is a separate fact.' : ''} A transfer is evidence of movement, not of ownership or intent.
    </p>}
    {explain === 'program' && <p className="tx-explain">
      {programs.length ? programs.map(program => {
        const programLabel = labelFor?.(program);
        return `${short(program)}${programLabel ? ` is labelled ${programLabel.entity} (${programLabel.category})` : ' has no label, so it is recorded only as an invoked program address'}. `;
      }).join('') : 'No program addresses were recorded for this transaction.'} Program addresses show what executed the transaction; they do not identify who controls it.
    </p>}

    <div className="tx-actions">
      <button type="button" aria-pressed={explain === 'tx'} onClick={() => setExplain(value => value === 'tx' ? null : 'tx')}>Explain this transaction</button>
      <button type="button" onClick={() => { setAll(true); document.getElementById('tx-related')?.scrollIntoView({ block: 'nearest' }); }}>Show related transfers ({legs.length})</button>
      <button type="button" onClick={() => onFocusWallet(counterparty)}>Follow the {inbound ? 'sending' : 'receiving'} wallet</button>
      <button type="button" aria-pressed={explain === 'program'} disabled={!programs.length} onClick={() => setExplain(value => value === 'program' ? null : 'program')}>Explain this program</button>
      <a href={`https://solscan.io/tx/${encodeURIComponent(transaction.sig)}`} target="_blank" rel="noreferrer">Show supporting evidence ↗</a>
      {onPin && <button type="button" onClick={() => onPin({ address: counterparty })}>Pin to case</button>}
      {onTrace && <button type="button" onClick={() => onTrace(counterparty)}>Trace this wallet</button>}
      <button type="button" onClick={() => onSection('transfers')}>Open transfers</button>
    </div>

    <div className="tx-legs" id="tx-related">
      <h3>Related transfers in this transaction ({legs.length})</h3>
      {shown.map(item => <LegButton key={item.id} item={item} wallet={wallet} active={item.id === leg.id} onSelect={onSelectLeg}/>)}
      {!all && legs.length > PAGE && <button type="button" className="doc-more" onClick={() => setAll(true)}>Show all {legs.length} transfers</button>}
    </div>
  </section>;
}