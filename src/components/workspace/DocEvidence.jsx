import { useState } from 'react';

export default function DocEvidence({ sources = [], children, id }) {
  const [open, setOpen] = useState(false);
  return <section className="doc-evidence" id={id}>
    <button type="button" data-command="evidence" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Hide evidence' : 'Evidence'}</button>
    {open && <div className="doc-evidence-body">
      {sources.length > 0 && <ul>{sources.map(source => <li key={source}>{source}</li>)}</ul>}
      {children}
    </div>}
  </section>;
}