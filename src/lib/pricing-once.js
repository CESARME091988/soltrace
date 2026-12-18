// One automatic pricing run per investigation, shared by every surface that can
// start one: the case file prices on its own, and the value module prices on
// request. A stored summary stops a second run either way.
const claimed = new Set();

export function releasePricingRun(investigationId) {
  claimed.delete(investigationId);
}

export function claimPricingRun(investigationId) {
  if (!investigationId || claimed.has(investigationId)) return false;
  claimed.add(investigationId);
  return true;
}