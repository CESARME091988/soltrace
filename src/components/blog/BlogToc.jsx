import { articleSections } from '@/lib/blog-follow-the-money';

function TocList() {
  return <ol>
    {articleSections.map(([id, label]) => <li key={id}>
      <a href={`#${id}`}>{label}</a>
    </li>)}
  </ol>;
}

// Desktop: a sticky list beside the measure. Mobile: one collapsed disclosure.
export default function BlogToc() {
  return <>
    <nav className="st-art-toc" aria-label="Contents">
      <h2>Contents</h2>
      <TocList />
    </nav>
    <details className="st-art-toc-mobile">
      <summary>On this page</summary>
      <TocList />
    </details>
  </>;
}