// Presentation only: small amounts stay in the underlying evidence and totals.
export function isReportDust({ token, units, usd }) {
  if (token === 'SOL') return /^\d+$/.test(String(units)) && BigInt(units) < 1_000_000n;
  return typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 && usd < 0.01;
}