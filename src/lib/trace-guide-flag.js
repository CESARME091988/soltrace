// The TRACE flag. Default off: nothing in the guided layer renders until it is
// switched on, and switching it off returns the workspace to its original
// behaviour without touching any case record.
const KEY = 'soltrace.trace-guide';
const EVENT = 'soltrace:trace-guide-flag';

export function readTraceGuideFlag() {
  if (typeof window === 'undefined') return false;
  try {
    const param = new URLSearchParams(window.location.search).get('trace');
    if (param === 'on' || param === '1') {
      window.localStorage.setItem(KEY, 'on');
      return true;
    }
    if (param === 'off' || param === '0') {
      window.localStorage.setItem(KEY, 'off');
      return false;
    }
    return window.localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function writeTraceGuideFlag(on) {
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* a blocked storage quota must never break the workspace */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { on } }));
}

export function subscribeTraceGuideFlag(handler) {
  const listener = event => handler(!!event.detail?.on);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}