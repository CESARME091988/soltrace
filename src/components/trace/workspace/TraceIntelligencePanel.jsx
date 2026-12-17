import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, PanelRightClose } from 'lucide-react';
import useTraceEntity from '@/hooks/useTraceEntity';
import TraceGuidePanel from '@/components/trace-guide/TraceGuidePanel';
import Address from '@/components/Address';
import { moduleById } from '@/components/trace/workspace/modules';

// TRACE is the companion beside the evidence: the entity, the context the reader
// is in, one observation the pages support, one interpretation, and the next
// check. Everything here is derived from retrieved evidence; nothing claims
// ownership, intent or wrongdoing.
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

// The four directions the evidence can show, in words, with the counts each one
// rests on. A counterparty that sent and received gets both sides stated.
function directionSentence(pick) {
  if (pick.direction === 'both') {
    return `both directions, ${plural(pick.inCount, 'transfer', 'transfers')} in and ${plural(pick.outCount, 'transfer', 'transfers')} out`;
  }
  if (pick.direction === 'unknown') return 'transfers whose direction the retrieved legs do not establish';
  return `${plural(pick.count, 'transfer', 'transfers')} ${pick.direction === 'out' ? 'out' : 'in'}`;
}

export function readPanel({ metrics, selected, context, moduleId }) {
  const wallet = selected?.address ?? null;
  if (wallet && context?.overview) {
    const pick = context.overview;
    const sides = directionSentence(pick);
    const basisName = pick.basis === 'historical' ? 'historically priced' : pick.basis === 'estimate' ? 'estimated' : 'priced';
    const observation = pick.share !== null
      ? `This counterparty carries ${pick.share}% of the ${basisName} value this wallet moved, across ${sides}.`
      : pick.valued
        ? `This counterparty carries no share of the comparable value, across ${sides}.`
        : `This counterparty appears in ${sides}, none of which could be priced.`;
    return {
      observation,
      interpretation: pick.direction === 'both'
        ? 'Value moved both ways. What it sent and what it received are separate figures, so its net position is smaller than its gross activity, and both sides are shown rather than one being chosen.'
        : 'A large share is a relationship in the retrieved pages. It can be one settlement, a shared service address or a wallet the subject uses repeatedly.',
      alternative: pick.basis === 'estimate'
        ? 'These percentages use current price estimates, not the price at the time of each transfer, so they cannot be compared with historical figures.'
        : pick.unpriced
          ? `${plural(pick.unpriced, 'transfer', 'transfers')} with this counterparty carry no price point and are absent from its dollar figure.`
          : 'Nothing here shows who controls either wallet, and one large transfer weighs as much as many small ones.',
      verify: 'Open its transfers, compare the dates, and check the tokens before drawing a pattern.',
      action: { label: 'Show its transfers', module: 'transactions' },
    };
  }
  if (wallet) {
    return {
      observation: selected.label
        ? `This wallet is labelled ${selected.label} in the public table or your private labels.`
        : 'This wallet has no label in the public table or your private labels.',
      interpretation: `${plural(selected.in ?? 0, 'transfer', 'transfers')} in and ${plural(selected.out ?? 0, 'transfer', 'transfers')} out were observed across the pages read.`,
      alternative: 'A label is an attribution from its source, not a finding of this trace, and an unlabelled wallet is not therefore suspicious.',
      verify: 'Compare its transfers with the ones on either side of it in the timeline.',
      action: { label: 'Show its transfers', module: 'transactions' },
    };
  }
  if (context?.transfer) {
    return {
      observation: 'A transaction is open on the evidence.',
      interpretation: context.transfer.ambiguous
        ? 'It carries more than one transfer leg, so the panel asks which leg to inspect rather than choosing one.'
        : 'The selected leg is priced and listed with the source of its price point.',
      alternative: 'One transaction can settle several unrelated legs, so a single leg is not the whole movement.',
      verify: 'Check the signature on an explorer and read each leg it settled.',
      action: { label: 'Open transactions', module: 'transactions' },
    };
  }
  if (context?.day) {
    return {
      observation: `The evidence is filtered to ${context.day}.`,
      interpretation: 'The figures above stay at full scope; only the module bodies follow the day you picked.',
      alternative: 'A busy day can also be one large settlement split across instructions.',
      verify: 'Clear the day and compare the same counterparties across the whole window.',
      action: { label: 'Compare the timeline', module: 'timeline' },
    };
  }
  if (moduleId === 'overview') {
    return {
      observation: context?.priced?.pricedCount
        ? `${plural(context.priced.pricedCount, 'transfer carries', 'transfers carry')} a historical price point.`
        : 'The overview summarises what the pages already support.',
      interpretation: 'The brief, the value chart and the ranked counterparties all read the same priced transfers.',
      alternative: 'Unpriced transfers are absent from the dollar figures, so a total can understate what moved.',
      verify: 'Open the value module and check the pricing coverage line.',
      action: { label: 'Open value evidence', module: 'money' },
    };
  }
  // Inside the Network module TRACE describes the relationship population that is
  // on screen, and never suggests opening the module the reader is already in.
  if (moduleId === 'network') {
    const population = context?.counterparties?.total ?? metrics.counterparties ?? 0;
    const repeated = metrics.repeated ?? 0;
    return {
      observation: population
        ? `I found ${plural(population, 'direct counterparty', 'direct counterparties')}.${repeated ? ` Of those, ${repeated} appear in more than one transfer.` : ''}`
        : 'No direct counterparty has been read yet.',
      interpretation: 'The map is that population: one line per observed direction, sized by the metric you chose. Select a wallet and I will read its own evidence.',
      alternative: 'Two wallets appearing in the same transfer does not establish that one controls the other, and a display filter never changes the population.',
      verify: 'Select a wallet, or size the nodes by historical USD to see which relationships carry the value.',
      action: { label: 'Compare the timeline', module: 'timeline' },
    };
  }
  if (metrics.bridgeTransfers) {
    return {
      observation: `${plural(metrics.bridgeTransfers, 'bridge transfer was', 'bridge transfers were')} detected in the pages read.`,
      interpretation: `Bridge program calls appear in ${plural(metrics.bridgePrograms ?? 0, 'transaction', 'transactions')}.`,
      alternative: 'A bridge can be used for an ordinary transfer between the owner’s own wallets.',
      verify: 'Check the destination address on the bridge explorer; an initiation is not proof of arrival.',
      action: { label: 'Inspect cross-chain', module: 'crosschain' },
    };
  }
  if (metrics.repeated) {
    return {
      observation: `${plural(metrics.repeated, 'counterparty appears', 'counterparties appear')} in more than one transfer.`,
      interpretation: 'Repeated contact is where a pattern starts to show. It is a relationship in the data, not evidence that one party controls both wallets.',
      alternative: 'A service, a router or a market maker can appear repeatedly without any relationship to the subject.',
      verify: 'Compare the tokens and the intervals between the repeat transfers.',
      action: { label: 'Read the network', module: 'network' },
    };
  }
  if (metrics.counterparties) {
    return {
      observation: `${plural(metrics.counterparties, 'direct counterparty appears', 'direct counterparties appear')} in the pages read.`,
      interpretation: 'Each line is a transfer the retrieved transactions record. Nothing beyond these pages is inferred.',
      alternative: 'Wallets that never touch this one directly can still belong to the same flow.',
      verify: 'Open the network module and select a counterparty to read its own transfers.',
      action: { label: 'Read the network', module: 'network' },
    };
  }
  return {
    observation: 'No direct counterparty has been read yet.',
    interpretation: 'Capture is still adding pages, or this wallet has no direct transfers in the window that was requested.',
    alternative: 'An empty result can also mean the activity falls outside the requested window.',
    verify: 'Widen the window or continue the trace before concluding anything.',
    action: { label: 'Check what remains unknown', module: 'signals' },
  };
}

export default function TraceIntelligencePanel({ metrics, selected, context, moduleId, peek, expanded = true, onModule, onCollapse, onExpand }) {
  const canvas = useRef(null);
  const [guide, setGuide] = useState(false);
  const [explain, setExplain] = useState(false);
  // The entity reads the reader: an open dialogue makes it listen or explain, a
  // selection focuses it, and each new selection sends one discovery pulse.
  const entity = useTraceEntity(canvas, guide ? 'listening' : explain ? 'explaining' : selected?.address ? 'focusing' : 'idle');
  useEffect(() => { if (selected?.address) entity.current?.pulse(); }, [selected?.address, entity]);

  const wallet = selected?.address ?? null;
  const read = readPanel({ metrics, selected, context, moduleId });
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
    {/* Region 1: identity, the module the reader is in, the entity, the control. */}
    <div className="ws-panel-top">
      <div className="ws-panel-head">
        <p className="ws-panel-eyebrow">TRACE <i>/</i> intelligence</p>
        <span className="ws-panel-peek">{peek}</span>
        <button type="button" onClick={expanded ? onCollapse : onExpand} aria-expanded={expanded}
          aria-label={expanded ? 'Minimize TRACE panel' : 'Open TRACE intelligence'}>
          {expanded ? <PanelRightClose size={15} aria-hidden="true"/> : <ChevronUp size={15} aria-hidden="true"/>}
        </button>
      </div>
      <p className="ws-panel-context">
        {moduleById(moduleId).label}
        {context?.zone ? ` · ${context.zone === 'utc' ? 'UTC' : 'local time'}` : ''}
        {context?.day ? ` · ${context.day}` : ''}
      </p>
      <div className="ws-panel-entity" aria-hidden="true"><canvas ref={canvas}/></div>
    </div>

    {/* Region 2: the only scrolling region. */}
    <div className="ws-panel-body">

      {wallet && <div className="ws-panel-selection">
        <p className="ws-panel-label">Selected wallet</p>
        <Address address={wallet} chain="Solana"/>
      </div>}

      <div className="ws-panel-block">
        <p className="ws-panel-observation">{read.observation}</p>
        <p className="ws-panel-read">{read.interpretation}</p>
        <p className="ws-panel-line" data-kind="alt">{read.alternative}</p>
        <p className="ws-panel-line" data-kind="verify">{read.verify}</p>
        <p className="ws-panel-next">Next: {read.action.label.toLowerCase()}.</p>
      </div>

      {explain && <div className="ws-panel-block">
        <p className="ws-panel-label">What the pages show</p>
        {notes.map(line => <p key={line} className="ws-panel-line">{line}</p>)}
        {context?.priced && <p className="ws-panel-line mono">Pricing: {context.priced.pricedCount} priced · {context.priced.unpricedCount} unpriced</p>}
        {context?.pricingState && <p className="ws-panel-line mono">{context.pricingState}{context.pricingCoverage === null || context.pricingCoverage === undefined ? '' : ` · ${context.pricingCoverage}% of legs priced`}</p>}
      </div>}

      {explain && context?.metrics?.length > 0 && <div className="ws-panel-block">
        <p className="ws-panel-label">How these figures differ</p>
        <p className="ws-panel-line">Gross transfer volume counts every priced leg, matched round trips included. Value sent and received are the same legs split by direction, also including round trips. Net observed movement is sent minus received. Net drained removes matched round trips, so it is the churn-free figure. They differ because of the transfers each one includes, not because one of them is wrong.</p>
        {context.metrics.map(metric => <p key={metric.id} className="ws-panel-line">
          <strong>{metric.label}:</strong> {metric.definition} <span className="mono">({metric.sign})</span>
        </p>)}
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