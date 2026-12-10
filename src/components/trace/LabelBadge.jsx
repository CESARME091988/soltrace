import { categoryLabel, categoryTone } from '@/lib/entity-labels';

export default function LabelBadge({ label, withCategory = false }) {
  if (!label?.entity) return null;
  return <span className={`label-badge label-badge--${categoryTone(label.category)}`} title={`${label.entity} · ${categoryLabel(label.category)} · ${label.private ? 'your label' : label.source}`}>
    <span className="label-badge-dot" aria-hidden="true"/>{label.entity}{withCategory ? ` · ${categoryLabel(label.category)}` : ''}
  </span>;
}