import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

// One framed figure for the article: a diagram or a product screenshot, with a
// caption, a title where the figure needs naming, and click-to-enlarge.
//
// An image carries its own width and height so the space is reserved before it
// loads, and only a priority image (the hero) skips lazy loading.
export default function ArticleFigure({
  label, title, caption, children, src, srcSet, alt, width, height, priority = false, zoom = true,
}) {
  const [open, setOpen] = useState(false);
  const media = src
    ? <img className="st-fig-img" src={src} srcSet={srcSet} alt={alt} width={width} height={height}
      loading={priority ? 'eager' : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : 'auto'} />
    : children;

  return <figure className="st-fig">
    {title && <h3 className="st-fig-title">{title}</h3>}
    <div className="st-fig-frame">
      {media}
      {zoom && <button type="button" className="st-fig-zoom" onClick={() => setOpen(true)}
        aria-label={`Enlarge: ${title || label || 'figure'}`}>
        <Maximize2 size={12} aria-hidden="true" /> Enlarge
      </button>}
    </div>
    <figcaption className="st-fig-cap">
      {label && <b>{label}</b>}
      {caption}
    </figcaption>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent style={{ width: 'min(1180px, 96vw)', maxWidth: 'min(1180px, 96vw)' }}
        className="st-fig-lightbox">
        <DialogTitle className="sr-only">{title || label || 'Figure'}</DialogTitle>
        <DialogDescription className="sr-only">{caption}</DialogDescription>
        <div className="st-fig-lightbox-inner">{media}</div>
        {caption && <p className="st-fig-lightbox-cap">{caption}</p>}
      </DialogContent>
    </Dialog>
  </figure>;
}