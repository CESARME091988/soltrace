import { ARTICLE } from '@/lib/blog-follow-the-money';
import { Figure } from '@/components/blog/BlogProse';
import BlogSpine from '@/components/blog/BlogSpine';

export default function BlogHero() {
  return <header className="st-art-hero">
    <p className="st-art-eyebrow">{ARTICLE.eyebrow}</p>
    <h1 className="st-art-title">{ARTICLE.title}</h1>
    <p className="st-art-sub">{ARTICLE.subtitle}</p>

    <div className="st-art-byline">
      <span className="st-art-monogram" aria-hidden="true">CM</span>
      <div>
        <p><b>{ARTICLE.author}</b> · {ARTICLE.authorRole}</p>
        <p className="st-art-meta">
          <time dateTime={ARTICLE.published}>{ARTICLE.publishedLabel}</time>
          {' · '}{ARTICLE.readingMinutes} min read
          {' · '}No sign-in or wallet needed to read this page
        </p>
      </div>
    </div>

    <Figure hero label="Schematic" caption="What a trace has to explain: legs into and out of a subject wallet, an exit to a bridge program, and a leg the pricing pipeline could not value. This is a drawing, not a screenshot of a live investigation.">
      <BlogSpine />
    </Figure>
  </header>;
}