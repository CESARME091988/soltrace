import Address from '@/components/Address';

export default function DocIdentity({ title, address, chain = 'Solana', label, figures = [], note, actions }) {
  return <section className="doc-identity" aria-label="Identity">
    <div className="doc-identity-line">
      <strong className="doc-identity-title">{title}</strong>
      {address && <Address address={address} />}
      <span className="doc-tag">{chain}</span>
      <span className="doc-tag">{label || 'No label'}</span>
      {figures.map(figure => <span className="doc-figure" key={figure}>{figure}</span>)}
      {actions && <div className="doc-identity-actions">{actions}</div>}
    </div>
    {note && <p className="doc-identity-note">{note}</p>}
  </section>;
}