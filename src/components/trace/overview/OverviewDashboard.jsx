import OverviewBrief from '@/components/trace/overview/OverviewBrief';
import ValueMovementChart from '@/components/trace/overview/ValueMovementChart';
import CounterpartyBars from '@/components/trace/overview/CounterpartyBars';
import ActivityChart from '@/components/trace/overview/ActivityChart';
import SignalList from '@/components/trace/overview/SignalList';
import '@/components/trace/overview/overview.css';

// The executive view of one investigation: what happened, where the value came
// from and went, who deserves attention, what to check next and what is still
// unknown. Every panel reads a figure the report already computed.
export default function OverviewDashboard({ data, busy, onWallet, onEvidence, onModule, onDay }) {
  const { sentences, value, counterparties, ranking, scope, activity, signals, unknown, evidence, day } = data;
  const hasPeers = counterparties.length > 0;
  return <div className="ov" data-compact={!hasPeers || undefined}>
    <OverviewBrief sentences={sentences} evidence={evidence} onModule={onModule} busy={busy}/>
    <div className="ov-row" data-span={hasPeers ? undefined : 'full'}>
      <ValueMovementChart value={value} onEvidence={() => onModule('money')}/>
      {hasPeers && <CounterpartyBars
        rows={counterparties}
        other={ranking?.other ?? null}
        scope={scope ?? ranking?.scope ?? null}
        onWallet={onWallet}
        onEvidence={onEvidence}
        onViewAll={() => onModule('counterparties')}
      />}
    </div>
    <div className="ov-row" data-span={activity.length ? undefined : 'full'}>
      {activity.length > 0 && <ActivityChart days={activity} active={day} onDay={onDay} onModule={onModule}/>}
      <SignalList signals={signals} unknown={unknown} onModule={onModule} onWallet={onWallet}/>
    </div>
  </div>;
}