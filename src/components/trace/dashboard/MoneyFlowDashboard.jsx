import { useMemo } from 'react';
import { countText } from '@/lib/money-figure';
import { buildFinancialDashboard, walletDetail } from '@/lib/financial-dashboard';
import FinancialRibbon from '@/components/trace/dashboard/FinancialRibbon';
import RelationshipPanel from '@/components/trace/dashboard/RelationshipPanel';
import SelectedWalletStrip from '@/components/trace/dashboard/SelectedWalletStrip';
import FinancialSummary from '@/components/trace/financial/FinancialSummary';
import ValueKpis from '@/components/trace/ValueKpis';
import ValueOverTime from '@/components/trace/ValueOverTime';
import ValueSankey from '@/components/trace/ValueSankey';
import '@/components/trace/dashboard/dashboard.css';

// The Overview: one financial population, read four ways.
export default function MoneyFlowDashboard({
  flow, basis, onBasis, selected, onSelect, onInspect, onNetwork, onTimeline, onCopy,
  onPrice, running, totals, bridge, coverage, analytics, status, onSection,
}) {
  const labels = useMemo(() => new Map((flow?.nodes ?? []).map(node => [node.id, node.label])), [flow]);
  const model = useMemo(() => buildFinancialDashboard({
    legs: flow?.legs ?? [], wallet: flow?.wallet, labels, basis, topN: 5,
  }), [flow, labels, basis]);
  const detail = useMemo(() => walletDetail(model, selected), [model, selected]);
  const priced = model.transfers.priced > 0;
  const hasMovement = model.transfers.eligible > 0;

  if (!hasMovement) return <p className="fd-empty">
    No subject transfer is stored for this investigation yet
    {model.populations.context > 0
      ? `: ${countText(model.populations.context)} third-party context legs exist and open in the route map's expanded context.`
      : '.'}
  </p>;

  return <div className="fd">
    <FinancialRibbon model={model}/>

    {!priced && <section className="fd-unpriced" aria-label="Observed activity without pricing">
      <h4>Observed activity, no historical pricing yet</h4>
      <p>
        The subject population holds {countText(model.transfers.eligible)} observed transfers between the subject and
        {countText(model.counterparties.unique)} counterparties: {countText(model.received.legs)} in,
        {countText(model.sent.legs)} out. Rankings below are by transfer count, because no subject leg carries a
        historical price point, so the net movement is unavailable rather than zero.
        {model.populations.context > 0 && ` ${countText(model.populations.context)} third-party context legs are disclosed separately and excluded from every subject figure.`}
      </p>
      {onPrice && <div className="fd-unpriced-actions">
        <button type="button" onClick={onPrice} disabled={running}>{running ? 'Pricing\u2026' : 'Price transfers'}</button>
      </div>}
    </section>}

    <div className="fd-panels">
      <RelationshipPanel side="in" title="Received from" rows={model.incoming.rows}
        total={model.incoming.totalUsd} other={model.incoming.other} selected={selected}
        onSelect={onSelect} scaleUsd={model.scaleUsd} priced={priced} basis={basis}/>
      <RelationshipPanel side="out" title="Sent to" rows={model.outgoing.rows}
        total={model.outgoing.totalUsd} other={model.outgoing.other} selected={selected}
        onSelect={onSelect} scaleUsd={model.scaleUsd} priced={priced} basis={basis}/>
    </div>

    <SelectedWalletStrip detail={detail} wallet={model.wallet}
      onInspect={() => onInspect?.(selected, detail)}
      onNetwork={onNetwork} onTimeline={onTimeline} onCopy={onCopy} onClear={() => onSelect(null)}/>

    <p className="fd-empty" style={{ marginTop: -6 }}>
      {countText(model.counterparties.unique)} unique counterparties
      {model.counterparties.both > 0 && ` \u00b7 ${countText(model.counterparties.both)} observed in both directions`}
      {model.transfers.transactions > 0 && ` \u00b7 ${countText(model.transfers.transactions)} unique transactions`}
      {model.transfers.unpriced > 0 && ` \u00b7 ${countText(model.transfers.unpriced)} of ${countText(model.transfers.eligible)} subject legs unpriced`}
      {model.populations.context > 0 && ` \u00b7 ${countText(model.populations.context)} third-party context legs excluded`}
      {model.populations.self > 0 && ` \u00b7 ${countText(model.populations.self)} self-transfers excluded`}
      {model.populations.unknown > 0 && ` \u00b7 ${countText(model.populations.unknown)} unclassifiable legs`}
      {model.populations.unresolved > 0 && ` \u00b7 ${countText(model.populations.unresolved)} legs without a transaction identity`}
      {model.populations.conflicting > 0 && ` \u00b7 ${countText(model.populations.conflicting)} conflicting valuations`}
    </p>

    {totals && <details className="fd-more-intel">
      <summary>Additional financial intelligence</summary>
      <div className="fd-more-intel-body">
        <FinancialSummary totals={totals} bridge={bridge} coverage={coverage} basis={basis} onBasis={onBasis} onSection={onSection}/>
        {status && <p className="fd-empty" style={{ margin: 0 }}>{status}</p>}
        {analytics && <>
          <ValueKpis analytics={analytics}/>
          <ValueOverTime analytics={analytics}/>
          <ValueSankey analytics={analytics} onSelect={group => group.addresses?.[0] && onSelect?.(group.addresses[0])}/>
        </>}
        <p className="fd-empty" style={{ margin: 0 }}>
          Each observed leg is counted once. A wallet for which no further movement was retrieved is an
          observation, not a finding, and is disclosed rather than counted as an exit.
        </p>
      </div>
    </details>}
  </div>;
}