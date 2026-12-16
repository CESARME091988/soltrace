// The TRACE flag. Default off: nothing in the guided layer renders until it is
// switched on, and switching it off returns the workspace to its original
// behaviour without touching any case record.
const KEY = 'soltrace.trace-guide';
const EVENT = 'soltrace:trace-guide-flag';

// The guide is visible while the app is being worked on and stays off on the
// published site until it is switched on there. A stored choice or a ?trace=
// parameter always wins.
const PUBLISHED_HOSTS = ['sol-trace.app', 'www.sol-trace.app'];

const defaultOn = () => typeof window !== 'undefined' && !PUBLISHED_HOSTS.includes(window.location.hostname);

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
    const stored = window.localStorage.getItem(KEY);
    if (stored === 'on') return true;
    if (stored === 'off') return false;
    return defaultOn();
  } catch {
    return defaultOn();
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