import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { kpiItems, KPI_PRIMARY } from '@/components/trace/workspace/kpi-items';

// The overview strip: each figure printed once, with the scope it belongs to.
// The six capture figures always show; the value figures fold away on narrower
// desktops and are never dropped.
export default function KpiStrip({ metrics, priced }) {
  const items = kpiItems(metrics, priced);
  const [expanded, setExpanded] = useState(false);
  const cell = ([label, value, note, full], secondary) => <div key={label} className="ws-kpi" data-secondary={secondary || undefined} title={`${full}: ${note}`}>
    <dt aria-label={full} title={full}>{label}</dt>
    <dd className="mono">{value}</dd>
    <span className="ws-kpi-note">{note}</span>
  </div>;
  const secondary = items.slice(KPI_PRIMARY);
  return <div className="ws-kpis-wrap" data-expanded={expanded || undefined}>
    <dl className="ws-kpis" aria-label="Investigation overview">
      {items.slice(0, KPI_PRIMARY).map(item => cell(item, false))}
      {secondary.map(item => cell(item, true))}
    </dl>
    {secondary.length > 0 && <button type="button" className="ws-kpis-more" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      <ChevronDown size={13} aria-hidden="true"/>{expanded ? 'Fewer figures' : `More figures (${secondary.length})`}
    </button>}
  </div>;
}