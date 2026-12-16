import { useEffect, useRef } from 'react';
import { ChevronRight, ChevronUp, PanelRightClose } from 'lucide-react';
import { mountTraceEntity } from '@/lib/trace-entity';
import TraceNarrator from '@/components/trace-guide/TraceNarrator';
import Address from '@/components/Address';
import { moduleById } from '@/components/trace/workspace/modules';

// TRACE stays in the workspace: the entity, the current context, what the
// figures mean, and the ways further in.
const nextSteps = [
  ['Explore the network', 'network'],
  ['Follow the money', 'money'],
  ['Analyse historical value', 'money'],
  ['Explain significant transactions', 'transactions'],
  ['Show what remains unknown', 'signals'],
  ['Open full report', 'document'],
];

export default function TraceIntelligencePanel({ metrics, selected, context, live, moduleId, peek, expanded = true, onModule, onCollapse, onExpand }) {
  const canvas = useRef(null);
  useEffect(() => mountTraceEntity(canvas.current), []);

  const wallet = selected?.address ?? null;
  const observations = [
    `${metrics.pages} ${metrics.pages === 1 ? 'page' : 'pages'} read, ${metrics.transactions} unique ${metrics.transactions === 1 ? 'transaction' : 'transactions'}, ${metrics.legs} transfer ${metrics.legs === 1 ? 'leg' : 'legs'}.`,
    metrics.counterparties
      ? `${metrics.counterparties} direct ${metrics.counterparties === 1 ? 'counterparty' : 'counterparties'}, ${metrics.assets} direct ${metrics.assets === 1 ? 'asset' : 'assets'}.`
      : 'No direct counterparty appears in the pages read.',
    metrics.addresses > metrics.counterparties
      ? `${metrics.addresses} addresses appear in the retrieved pages; ${metrics.addresses - metrics.counterparties} of them never touch the investigated wallet directly.`
      : null,
    metrics.bridgeTransfers ? `${metrics.bridgeTransfers} bridge ${metrics.bridgeTransfers === 1 ? 'transfer was' : 'transfers were'} detected. An initiation is not proof of arrival on the other chain.` : null,
  ].filter(Boolean);

  // The head row is also the mobile peek: it is the part left on screen when the
  // sheet is collapsed, so it carries the current one-line observation.
  return <aside className="ws-panel" data-open={expanded || undefined} aria-label="TRACE intelligence">
    <div className="ws-panel-head">
      <p className="ws-panel-eyebrow">TRACE <i>/</i> intelligence</p>
      <span className="ws-panel-peek">{peek}</span>
      <button type="button" onClick={expanded ? onCollapse : onExpand} aria-expanded={expanded}
        aria-label={expanded ? 'Minimize TRACE panel' : 'Open TRACE intelligence'}>
        {expanded ? <PanelRightClose size={15} aria-hidden="true"/> : <ChevronUp size={15} aria-hidden="true"/>}
      </button>
    </div>

    <div className="ws-panel-entity" aria-hidden="true"><canvas ref={canvas}/></div>

    <p className="ws-panel-module">Module <b>{moduleById(moduleId).label}</b>
      {context?.zone ? <span> · {context.zone === 'utc' ? 'UTC' : 'local time'}</span> : null}
      {context?.day ? <span> · filtered to {context.day}</span> : null}
    </p>

    {context && <TraceNarrator context={context} live={live}/>}

    {context?.transfer && <div className="ws-panel-block">
      <p className="ws-panel-label">Selected transaction</p>
      <p className="ws-panel-line mono">{context.transfer.signature.slice(0, 20)}…</p>
      <p className="ws-panel-note">{context.transfer.ambiguous ? 'This transaction carries more than one transfer; the panel asks which one to inspect.' : 'The transfer panel is open on this evidence.'}</p>
    </div>}

    {wallet && <div className="ws-panel-selection">
      <p className="ws-panel-label">Selected wallet</p>
      <Address address={wallet} chain="Solana"/>
      <p className="ws-panel-note">{selected.label ? `Labelled ${selected.label}.` : 'No label in the public table or your private labels.'}</p>
      {selected.in != null && <p className="ws-panel-note mono">{selected.in} in · {selected.out} out</p>}
    </div>}

    <div className="ws-panel-block">
      <p className="ws-panel-label">What the pages show</p>
      {observations.map(line => <p key={line} className="ws-panel-line">{line}</p>)}
    </div>

    <div className="ws-panel-block">
      <p className="ws-panel-label">Suggested next</p>
      <ul className="ws-panel-actions">
        {nextSteps.map(([label, target]) => <li key={label}>
          <button type="button" onClick={() => onModule(target)}>
            {label}
            <ChevronRight size={13} aria-hidden="true"/>
          </button>
        </li>)}
      </ul>
    </div>

    <p className="ws-panel-foot">A transfer is evidence of movement. It does not establish ownership, intent or wrongdoing.</p>
  </aside>;
}