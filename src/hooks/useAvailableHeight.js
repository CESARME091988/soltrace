import { useEffect } from 'react';

// The height actually left below whatever navigation the app renders. The
// element's own top offset is measured, so no navigation height is assumed and
// the preview iframe is handled the same way as a full window. It is read on
// mount, on a resize and on a change of the page's own size, never on scroll:
// the frame must not chase the document it is supposed to contain.
export default function useAvailableHeight(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return undefined;
    let frame = 0;
    let last = 0;
    const apply = () => {
      frame = 0;
      const top = el.getBoundingClientRect().top;
      const height = Math.max(320, Math.round(window.innerHeight - top));
      if (height === last) return;
      last = height;
      el.style.setProperty('--ws-h', `${height}px`);
    };
    const measure = () => { if (!frame) frame = window.requestAnimationFrame(apply); };
    apply();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [ref]);
}