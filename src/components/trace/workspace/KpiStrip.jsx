import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { kpiPrimary, kpiSecondary } from '@/components/trace/workspace/kpi-items';

// A single intelligence strip, not ten floating cards: seven figures separated
// by hairlines, with everything else one disclosure away.
export default function KpiStrip({ metrics, priced, checkpoint }) {
  const primary = kpiPrimary(metrics, priced);
  const secondary = kpiSecondary(metrics, priced, checkpoint);
  const [expanded, setExpanded] = useState(false);

  return <div className="ws-kpis-wrap" data-expanded={expanded || undefined}>
    <dl className="ws-kpis" aria-label="Investigation overview">
      {primary.map(item => <div key={item.id} className="ws-kpi" data-tone={item.tone} title={`${item.full}${item.note ? ` · ${item.note}` : ''}`}>
        <dt aria-label={item.full}>{item.label}</dt>
        <dd className="mono">{item.value}</dd>
      </div>)}
    </dl>
    <button type="button" className="ws-kpis-toggle" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      <ChevronDown size={13} aria-hidden="true" data-flip={expanded || undefined}/>
      <span>{expanded ? 'Hide details' : 'Investigation details'}</span>
    </button>
    {expanded && <dl className="ws-kpis-details" aria-label="Investigation details">
      {secondary.map(item => <div key={item.id}>
        <dt>{item.label}</dt>
        <dd className="mono">{item.value ?? '—'}</dd>
      </div>)}
    </dl>}
  </div>;
}