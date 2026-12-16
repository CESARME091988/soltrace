// TRACE is on. The only switch is the developer rollback `?trace=off`, which is
// read per visit so no stale stored value can hide the opening experience.
const KEY = 'soltrace.trace-guide';

export function readTraceGuideFlag() {
  if (typeof window === 'undefined') return true;
  try {
    const param = new URLSearchParams(window.location.search).get('trace');
    if (param === 'off' || param === '0') {
      window.localStorage.setItem(KEY, 'off');
      return false;
    }
    if (param === 'on' || param === '1') window.localStorage.setItem(KEY, 'on');
    return true;
  } catch {
    return true;
  }
}

export function useTraceGuideEnabled() {
  return readTraceGuideFlag();
}