// "ResizeObserver loop completed with undelivered notifications" is a browser
// notice, not an app failure: an observer delivered again before the frame
// ended, so the browser skips the rest of that pass. Chrome raises it through
// window.onerror, where it would otherwise be reported as an error. Ignore that
// one message and nothing else.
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
  if (Native) {
    // An observer callback that throws the same notice must not fail the page.
    window.ResizeObserver = class extends Native {
      constructor(callback) {
        super((entries, observer) => {
          try {
            callback(entries, observer);
          } catch (error) {
            if (!NOTICE.test(error?.message || '')) throw error;
          }
        });
      }
    };
  }
}