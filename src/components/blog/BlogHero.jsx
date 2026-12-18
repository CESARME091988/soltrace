import { ARTICLE } from '@/lib/blog-follow-the-money';
import BrandMark from '@/components/app/BrandMark';
import CoverArt from '@/components/blog/CoverArt';

// The article cover. The artwork is decoration and sits behind the text; the
// headline and supporting line are real HTML so they stay selectable, translatable
// and readable by a screen reader.
export default function BlogHero() {
  return <header className="st-cover">
    <div className="st-cover-art" aria-hidden="true"><CoverArt /></div>

    <div className="st-cover-inner">
      <div className="st-cover-brand">
        <BrandMark size={28} />
        <span className="st-cover-word">SOLTRACE</span>
        <span className="st-cover-tag">Blockchain investigation workspace</span>
      </div>

      <p className="st-art-eyebrow">{ARTICLE.eyebrow}</p>
      <h1 className="st-cover-title">{ARTICLE.coverTitle}</h1>
      <p className="st-cover-support">
        {ARTICLE.coverSupport.map((line, index) => <span key={line}>
          {index > 0 && <i aria-hidden="true" />}
          {line}
        </span>)}
      </p>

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
    </div>
  </header>;
}