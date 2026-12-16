import { kpiItems } from '@/components/trace/workspace/kpi-items';

// The overview strip: each figure printed once, with the scope it belongs to.
export default function KpiStrip({ metrics, priced }) {
  const items = kpiItems(metrics, priced);
  return <dl className="ws-kpis" aria-label="Investigation overview">
    {items.map(([label, value, note]) => <div key={label} className="ws-kpi">
      <dt>{label}</dt>
      <dd className="mono">{value}</dd>
      <span className="ws-kpi-note">{note}</span>
    </div>)}
  </dl>;
}