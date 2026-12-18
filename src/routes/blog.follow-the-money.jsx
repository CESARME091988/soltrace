import { createFileRoute } from '@tanstack/react-router';
import { articleHead, articleJsonLd } from '@/lib/blog-follow-the-money';
import BlogHero from '@/components/blog/BlogHero';
import BlogToc from '@/components/blog/BlogToc';
import ArticleBody from '@/components/blog/ArticleBody';
import BlogCaseStudy from '@/components/blog/BlogCaseStudy';
import ArticleClosing from '@/components/blog/ArticleClosing';
import BlogWhy from '@/components/blog/BlogWhy';
import BlogStack from '@/components/blog/BlogStack';
import BlogRealCases from '@/components/blog/BlogRealCases';
import ReadingProgress from '@/components/blog/ReadingProgress';
import '@/components/blog/blog.css';
import '@/components/blog/diagrams.css';
import '@/components/blog/visuals.css';

// Public engineering article. Server-rendered and outside the auth gate, so it
// loads for a signed-out visitor, a direct link and a crawler.
export const Route = createFileRoute('/blog/follow-the-money')({
  head: () => articleHead(),
  component: ArticlePage,
});

function ArticlePage() {
  return <>
    <ReadingProgress />
    <article className="st-article" id="article-top">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd()) }}
      />
      <BlogHero />
      <div className="st-art-grid">
        <BlogToc />
        <div className="st-art-body">
          <BlogWhy />
          <BlogStack />
          <ArticleBody />
          <BlogRealCases />
          <BlogCaseStudy />
          <ArticleClosing />
        </div>
      </div>
    </article>
  </>;
}