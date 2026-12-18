// Small editorial primitives shared by the article sections.
export function Section({ id, n, title, children }) {
  return <section id={id} aria-labelledby={`${id}-title`}>
    <p className="st-art-secnum">{n}</p>
    <h2 id={`${id}-title`}>{title}</h2>
    {children}
  </section>;
}

export function Figure({ label, caption, children, hero = false }) {
  return <figure className={`st-art-fig${hero ? ' st-art-fig--hero' : ''}`}>
    {children}
    <figcaption><b>{label}</b>{caption}</figcaption>
  </figure>;
}

export function Note({ tone, children }) {
  return <div className="st-art-note" data-tone={tone}>
    {children}
  </div>;
}