// Defer layout-affecting work until the next frame, outside resize delivery.
export function observeFrameSize(element, onSize) {
  let frame = null, pending, previous;
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    pending = entry.contentRect;
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (previous?.width === pending.width && previous?.height === pending.height) return;
      previous = pending;
      onSize(pending);
    });
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
    if (frame !== null) cancelAnimationFrame(frame);
  };
}