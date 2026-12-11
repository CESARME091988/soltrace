// Optional time window for a trace: UTC calendar days entered as YYYY-MM-DD and an
// optional starting signature to walk backwards from. Every field is optional, so a
// trace with no window behaves exactly as before.
const DAY = 86400;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

export const validDate = value => !value || (DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));

// Start-of-day for "from", inclusive end-of-day for "to", both in unix seconds.
export function windowTimestamps(window) {
  const from = window?.from && DATE.test(window.from) ? Date.parse(`${window.from}T00:00:00Z`) / 1000 : null;
  const to = window?.to && DATE.test(window.to) ? Date.parse(`${window.to}T00:00:00Z`) / 1000 + DAY - 1 : null;
  return { fromTs: Number.isFinite(from) ? from : null, toTs: Number.isFinite(to) ? to : null };
}

export const activeWindow = window => !!(window && (window.from || window.to || window.startBefore));

const shortSig = signature => (signature.length > 13 ? `${signature.slice(0, 6)}…${signature.slice(-6)}` : signature);

export function windowLabel(window) {
  if (!activeWindow(window)) return '';
  const parts = [];
  if (window.from || window.to) parts.push(`Time window: ${window.from || 'earliest'} to ${window.to || 'now'} UTC`);
  if (window.startBefore) parts.push(`Started before tx: ${shortSig(window.startBefore)}`);
  return parts.join(' · ');
}