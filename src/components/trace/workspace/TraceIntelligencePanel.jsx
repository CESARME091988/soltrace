import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, PanelRightClose } from 'lucide-react';
import { mountTraceEntity } from '@/lib/trace-entity';
import TraceGuidePanel from '@/components/trace-guide/TraceGuidePanel';
import Address from '@/components/Address';
import { moduleById } from '@/components/trace/workspace/modules';

// TRACE is the companion beside the evidence: the entity, the context the reader
// is in, one observation the pages support, one interpretation, and the next
// check. Everything here is derived from retrieved evidence; nothing claims
// ownership, intent or wrongdoing.
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

function readPanel({ metrics, selected, context }) {
  const wallet = selected?.address ?? null;
  if (wallet) {
    return {
      observation: selected.label
        ? `This wallet is labelled ${selected.label} in the public table or your private labels.`
        : 'This wallet has no label in the public table or your private labels.',
      interpretation: `${plural(selected.in ?? 0, 'transfer', 'transfers')} in and ${plural(selected.out ?? 0, 'transfer', 'transfers')} out were observed across the pages read. A label is an attribution from its source, not a finding of this trace.`,
      action: { label: 'Show its transfers', module: 'transactions' },
    };
  }
  if (context?.transfer) {
    return {
      observation: 'A transaction is open on the evidence.',
      interpretation: context.transfer.ambiguous
        ? 'It carries more than one transfer leg, so the panel asks which leg to inspect rather than choosing one.'
        : 'The selected leg is priced and listed with the source of its price point.',
      action: { label: 'Open transactions', module: 'transactions' },
    };
  }
  if (context?.day) {
    return {
      observation: `The evidence is filtered to ${context.day}.`,
      interpretation: 'The figures above stay at full scope; only the module bodies follow the day you picked.',
      action: { label: 'Compare the timeline', module: 'timeline' },
    };
  }
  if (metrics.bridgeTransfers) {
    return {
      observation: `${plural(metrics.bridgeTransfers, 'bridge transfer was', 'bridge transfers were')} detected in the pages read.`,
      interpretation: `Bridge program calls appear in ${plural(metrics.bridgePrograms ?? 0, 'transaction', 'transactions')}. An initiation does not establish arrival on the destination chain.`,
      action: { label: 'Inspect cross-chain', module: 'crosschain' },
    };
  }
  if (metrics.repeated) {
    return {
      observation: `${plural(metrics.repeated, 'counterparty appears', 'counterparties appear')} in more than one transfer.`,
      interpretation: 'Repeated contact is where a pattern starts to show. It is a relationship in the data, not evidence that one party controls both wallets.',
      action: { label: 'Read the network', module: 'network' },
    };
  }
  if (metrics.counterparties) {
    return {
      observation: `${plural(metrics.counterparties, 'direct counterparty appears', 'direct counterparties appear')} in the pages read.`,
      interpretation: 'Each line is a transfer the retrieved transactions record. Nothing beyond these pages is inferred.',
      action: { label: 'Read the network', module: 'network' },
    };
  }
  return {
    observation: 'No direct counterparty has been read yet.',
    interpretation: 'Capture is still adding pages, or this wallet has no direct transfers in the window that was requested.',
    action: { label: 'Check what remains unknown', module: 'signals' },
  };
}

export default function TraceIntelligencePanel({ metrics, selected, context, live, moduleId, peek, expanded = true, onModule, onCollapse, onExpand }) {
  const canvas = useRef(null);
  const [guide, setGuide] = useState(false);
  const [explain, setExplain] = useState(false);
  useEffect(() => mountTraceEntity(canvas.current), []);

  const wallet = selected?.address ?? null;
  const read = readPanel({ metrics, selected, context });
  // The entity reacts to what the reader is doing: a selection, a module change
  // or pricing arriving all change its signal. Motion respects the OS setting.
  const signal = wallet ? 'wallet' : context?.transfer ? 'transaction' : context?.priced ? 'priced' : 'idle';

  const notes = [
    `${plural(metrics.pages, 'page', 'pages')} read, ${plural(metrics.transactions, 'unique transaction', 'unique transactions')}, ${plural(metrics.legs, 'transfer leg', 'transfer legs')}.`,
    metrics.counterparties
      ? `${plural(metrics.counterparties, 'direct counterparty', 'direct counterparties')}, ${plural(metrics.assets, 'direct asset', 'direct assets')}.`
      : 'No direct counterparty appears in the pages read.',
    metrics.addresses > metrics.counterparties
      ? `${plural(metrics.addresses - metrics.counterparties, 'address appears', 'addresses appear')} in the pages without touching this wallet directly.`
      : null,
    metrics.excluded ? `${plural(metrics.excluded, 'lookalike transfer was', 'lookalike transfers were')} excluded before analysis.` : null,
  ].filter(Boolean);

  return <aside className="ws-panel" data-open={expanded || undefined} data-signal={signal} aria-label="TRACE intelligence">
    <div className="ws-panel-head">
      <p className="ws-panel-eyebrow">TRACE <i>/</i> intelligence</p>
      <span className="ws-panel-peek">{peek}</span>
      <button type="button" onClick={expanded ? onCollapse : onExpand} aria-expanded={expanded}
        aria-label={expanded ? 'Minimize TRACE panel' : 'Open TRACE intelligence'}>
        {expanded ? <PanelRightClose size={15} aria-hidden="true"/> : <ChevronUp size={15} aria-hidden="true"/>}
      </button>
    </div>

    <div className="ws-panel-entity" aria-hidden="true"><canvas ref={canvas}/></div>

    <div className="ws-panel-body">
      <p className="ws-panel-context">
        {moduleById(moduleId).label}
        {context?.zone ? ` · ${context.zone === 'utc' ? 'UTC' : 'local time'}` : ''}
        {context?.day ? ` · ${context.day}` : ''}
      </p>

      {wallet && <div className="ws-panel-selection">
        <p className="ws-panel-label">Selected wallet</p>
        <Address address={wallet} chain="Solana"/>
      </div>}

      <div className="ws-panel-block">
        <p className="ws-panel-observation">{read.observation}</p>
        <p className="ws-panel-read">{read.interpretation}</p>
        <p className="ws-panel-next">Next: {read.action.label.toLowerCase()}.</p>
      </div>

      {explain && <div className="ws-panel-block">
        <p className="ws-panel-label">What the pages show</p>
        {notes.map(line => <p key={line} className="ws-panel-line">{line}</p>)}
        {context?.priced && <p className="ws-panel-line mono">Pricing: {context.priced.pricedCount} priced · {context.priced.unpricedCount} unpriced</p>}
      </div>}

      {guide && context && <div className="ws-panel-block"><TraceGuidePanel context={context}/></div>}
    </div>

    <div className="ws-panel-actions">
      <button type="button" onClick={() => setGuide(value => !value)} aria-expanded={guide}>
        Ask TRACE <ChevronDown size={13} aria-hidden="true" data-flip={guide || undefined}/>
      </button>
      <button type="button" onClick={() => setExplain(value => !value)} aria-expanded={explain}>Explain this</button>
      <button type="button" onClick={() => onModule(read.action.module)}>Show evidence</button>
    </div>

    <p className="ws-panel-foot">A transfer is evidence of movement. It does not establish ownership, intent or wrongdoing.</p>
  </aside>;
}