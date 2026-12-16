// "ResizeObserver loop completed with undelivered notifications" is a browser
// notice, not an app failure: an observer delivered again before the frame
// ended, so the browser skips the rest of that pass. It is raised only when
// layout changes inside a delivery, so every observer created after this module
// runs is wrapped to enqueue its entries and call back on the next frame
// instead. Nothing is lost; consumers receive the same entries one frame later.
// Chrome raises the notice through window.onerror, so that one message is also
// ignored below. No other error is touched.
const NOTICE = /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/;

if (typeof window !== 'undefined' && !window.__stResizeGuard) {
  window.__stResizeGuard = true;

  window.addEventListener('error', event => {
    if (NOTICE.test(event.message || '')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  const Native = window.ResizeObserver;
  if (Native && !Native.__deferred) {
    class DeferredResizeObserver extends Native {
      constructor(callback) {
        let queue = [];
        let frame = 0;
        super(entries => {
          queue.push(...entries);
          if (frame) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            const batch = queue;
            queue = [];
            try {
              callback(batch, this);
            } catch (error) {
              if (!NOTICE.test(error?.message || '')) throw error;
            }
          });
        });
      }
    }
    DeferredResizeObserver.__deferred = true;
    window.ResizeObserver = DeferredResizeObserver;
  }
}