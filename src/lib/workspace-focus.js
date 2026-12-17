// A one-shot request to focus a wallet in a module that may not be mounted yet.
//
// The workspace opens a module through the existing `soltrace:open-module`
// event; the module then mounts a fresh tree, so a second event dispatched at
// the same moment would arrive before the listener exists. The request is
// therefore held here and handed to the first listener that asks for it, and
// consumed on read so a later remount never reapplies a stale focus.
let pending = null;
const listeners = new Set();

export function requestWalletFocus(address, module = 'timeline') {
  if (!address) return;
  pending = { address, module };
  for (const listener of [...listeners]) listener(pending);
}

export function takeWalletFocus() {
  const request = pending;
  pending = null;
  return request;
}

export function onWalletFocus(listener) {
  listeners.add(listener);
  if (pending) listener(pending);
  return () => listeners.delete(listener);
}

// Tests and navigation resets: forget any request that was never consumed.
export function clearWalletFocus() {
  pending = null;
}