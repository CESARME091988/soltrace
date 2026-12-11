import { useMemo, useState } from 'react';
import { roadmapSections, statusLabels } from '@/components/roadmap/roadmap-data';
import '@/components/roadmap/product-roadmap.css';

const filters = [
  { value: 'all', label: 'All' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'upcoming', label: 'Upcoming' },
];

export default function ProductRoadmap() {
  const [filter, setFilter] = useState('all');
  const all = useMemo(() => roadmapSections.flatMap(section => section.items), []);
  const shipped = all.filter(item => item.status === 'shipped').length;
  const upcoming = all.length - shipped;
  const pct = Math.round((shipped / all.length) * 100);
  const keep = item => filter === 'all' || (filter === 'shipped' ? item.status === 'shipped' : item.status !== 'shipped');
  const visible = roadmapSections
    .map(section => ({ ...section, items: section.items.filter(keep) }))
    .filter(section => section.items.length);

  return <section className="rm-page" aria-label="SolTrace roadmap">
    <header className="rm-hero">
      <span className="rm-eyebrow">Workspace / Roadmap</span>
      <h1>Product roadmap</h1>
      <p className="rm-lede">SolTrace is a free Solana forensics workspace. Every milestone marked shipped is live in the app today. The rest is in build or planned, and no dates are promised.</p>
      <div className="rm-progress">
        <div className="rm-progress-head">
          <span><strong>{shipped}</strong> shipped</span>
          <span><strong>{upcoming}</strong> upcoming</span>
          <span className="rm-progress-pct">{pct}% of milestones shipped</span>
        </div>
        <div className="rm-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Share of milestones shipped"><span style={{ width: `${pct}%` }}/></div>
      </div>
    </header>

    <div className="rm-filter" role="group" aria-label="Filter milestones">
      {filters.map(option => <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}>{option.label}</button>)}
    </div>

    {visible.map(section => <section key={section.id} className="rm-section" aria-labelledby={`rm-${section.id}`}>
      <div className="rm-section-head">
        <h2 id={`rm-${section.id}`}>{section.title}</h2>
        <span>{section.meta} · {section.items.length} {section.items.length === 1 ? 'item' : 'items'}</span>
      </div>
      <ul className="rm-list">
        {section.items.map(item => <li key={item.title} className="rm-item">
          <div className="rm-item-main">
            <h3>{item.title}</h3>
            <p>{item.detail}</p>
          </div>
          <span className={`rm-pill rm-pill--${item.status}`}>{statusLabels[item.status]}</span>
        </li>)}
      </ul>
    </section>)}

    <p className="rm-foot">Milestones ship when the on-chain data behind them is reliable, not on a marketing schedule. SolTrace is read-only: it never asks for a private key and never moves funds.</p>
  </section>;
}