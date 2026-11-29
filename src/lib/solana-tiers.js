export const tiers = {
  snapshot: { name: 'Snapshot', sol: '0.1', lamports: 100_000_000, hours: 24, maxDepth: 1, duration: '24 hours', features: ['Single-wallet parsed history', 'Basic inflow and outflow summary'] },
  deep: { name: 'Deep Trace', sol: '0.3', lamports: 300_000_000, hours: 168, maxDepth: 5, duration: '7 days', features: ['Interactive graph up to five hops', 'Address clustering and labels'] },
  full: { name: 'Full Investigation', sol: '0.5', lamports: 500_000_000, hours: 720, maxDepth: Infinity, duration: '30 days', features: ['Unlimited hops', 'Cross-chain CCTP and memecoin detour tracing', 'Downloadable PDF report'] },
};