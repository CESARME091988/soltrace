import { useEffect } from 'react';

// The height actually left below whatever navigation the app renders. The
// element's own top offset is measured, so no navigation height is assumed and
// the preview iframe is handled the same way as a full window.
export default function useAvailableHeight(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return undefined;
    const measure = () => {
      const top = el.getBoundingClientRect().top;
      const height = Math.max(320, Math.round(window.innerHeight - top));
      el.style.setProperty('--ws-h', `${height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [ref]);
}