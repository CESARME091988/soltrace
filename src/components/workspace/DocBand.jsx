export default function DocBand({ id, index, title, note, actions, children }) {
  return <section className="doc-band" id={id} aria-labelledby={`${id}-title`}>
    <header className="doc-band-head">
      {index && <small>{index}</small>}
      <h2 id={`${id}-title`}>{title}</h2>
      {note && <p className="doc-band-note">{note}</p>}
      {actions && <div className="doc-band-actions">{actions}</div>}
    </header>
    {children}
  </section>;
}