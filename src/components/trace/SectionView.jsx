import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import '@/components/trace/map.css';

export default function SectionView({ sections, section, onBack, onOpen }) {
  const index = sections.findIndex(item => item.id === section.id);
  const previous = index > 0 ? sections[index - 1] : null;
  const next = index >= 0 && index < sections.length - 1 ? sections[index + 1] : null;

  return <div className="map-section">
    <div className="map-section-bar">
      <button type="button" className="map-back" onClick={onBack}>
        <ArrowLeft size={14} aria-hidden="true" /> Investigation map
      </button>
      <span className="map-section-count">Section {index + 1} of {sections.length}</span>
    </div>

    <header className="map-section-head">
      <h1>{section.title}</h1>
      {section.note && <p>{section.note}</p>}
    </header>

    <div className="map-section-body">{section.body}</div>

    <nav className="map-section-nav" aria-label="Sections">
      <button type="button" disabled={!previous} onClick={() => previous && onOpen(previous.id)}>
        <ChevronLeft size={14} aria-hidden="true" /> {previous ? previous.title : 'Start'}
      </button>
      <button type="button" disabled={!next} onClick={() => next && onOpen(next.id)}>
        {next ? next.title : 'End'} <ChevronRight size={14} aria-hidden="true" />
      </button>
    </nav>
  </div>;
}