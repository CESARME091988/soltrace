import { useState } from 'react';
import { Download } from 'lucide-react';

// The slim sticky table of contents. It replaces the module rail: five chapters,
// plus the one export action the file needs at hand.
export default function ChapterNav({ items, onExport }) {
  const [active, setActive] = useState(items[0]?.id ?? null);
  return <nav className="cf-nav" aria-label="Case file chapters">
    <div className="cf-nav-links">
      {items.map(item => <a key={item.id} href={`#${item.id}`} data-active={active === item.id}
        onClick={() => setActive(item.id)}>{item.title}</a>)}
    </div>
    {onExport && <button type="button" className="cf-nav-export" onClick={onExport}>
      <Download size={14} aria-hidden="true"/><span>Export case file</span>
    </button>}
  </nav>;
}