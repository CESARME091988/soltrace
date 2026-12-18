import { ARTICLE_VIDEO } from '@/lib/blog-follow-the-money';

// Responsive 16:9 player. Lazy so it never blocks the article's first paint.
export default function VideoEmbed({ caption }) {
  return <figure className="st-art-video">
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${ARTICLE_VIDEO.id}`}
      title={ARTICLE_VIDEO.title}
      loading="lazy"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
    />
    <figcaption className="st-art-video-cap">{caption || ARTICLE_VIDEO.title}</figcaption>
  </figure>;
}