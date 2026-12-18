import { useEffect, useState } from 'react';

// A thin brand-green bar that fills as the reader moves through the article.
// Rendered outside <article> so the article's own clipping cannot trap it.
export default function ReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const article = document.getElementById('article-top');
      const doc = document.documentElement;
      const height = (article?.offsetHeight ?? doc.scrollHeight) - doc.clientHeight;
      const top = window.scrollY || doc.scrollTop || 0;
      setProgress(height > 0 ? Math.min(1, Math.max(0, top / height)) : 0);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return <div className="st-progress" aria-hidden="true">
    <span style={{ transform: `scaleX(${progress})` }} />
  </div>;
}