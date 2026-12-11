export const statusLabels = { shipped: 'Shipped', upnext: 'Up Next', planned: 'Planned' };

// One source of truth for the public roadmap. Only describe what the code in this
// repository actually does; upcoming items stay clearly unshipped.
export const roadmapSections = [
  {
    id: 'foundation',
    title: 'Foundation',
    meta: 'Completed before Phase 1',
    items: [
      { status: 'shipped', title: 'Solana wallet tracer', detail: 'Helius-parsed transfers for any address, 1 to 3 hops deep, with a 25 to 500 page budget or a run to completion.' },
      { status: 'shipped', title: 'Transaction flow graph', detail: 'Counterparties in the first ring with inflow and outflow filaments; selecting a wallet filters the transfer table.' },
      { status: 'shipped', title: 'Wallet search, holdings and history', detail: 'Live Solana balances plus finalized transfer history grouped by UTC day.' },
      { status: 'shipped', title: 'Persistent investigations', detail: 'Every trace is stored in pages you can reopen, resume, share as a link, or publish as a dossier.' },
      { status: 'shipped', title: '$TRACE token page', detail: 'Token overview, live chart and contract links, with optional coin payments for paid extras.' },
    ],
  },
  {
    id: 'phases',
    title: 'Phase 1 & Phase 2',
    meta: 'Completed',
    items: [
      { status: 'shipped', title: 'Cross-chain bridge detection foundation', detail: 'deBridge hops detected from the programs a transaction invokes.' },
      { status: 'shipped', title: 'Expanded multi-bridge coverage', detail: 'Wormhole, Mayan (including CPI-routed Swift v2), Relay and Circle CCTP v2, plus deBridge deduplication and 25-row pagination.' },
      { status: 'shipped', title: 'Entity labels on known wallets and programs', detail: 'Exchanges, bridges, pools and protocols labelled from a curated public table, with private labels you add yourself.' },
      { status: 'shipped', title: 'Likely exchange deposit address detection', detail: 'Addresses that behave like a CEX deposit address are flagged with a confidence level.' },
      { status: 'shipped', title: 'Automatic address-poisoning filter', detail: 'Lookalike-address dust attempts are detected and held out of totals and tables by default.' },
      { status: 'shipped', title: 'Uninterrupted background deep traces', detail: 'Large page budgets keep running in the background and resume without losing saved progress.' },
      { status: 'shipped', title: 'Persistent "remember me" sessions', detail: 'Optional long-lived sessions keep a signed-in investigator signed in between visits.' },
      { status: 'shipped', title: 'Chronological timeline view', detail: 'Every direct flow in order, with funding gaps, cross-chain hops and manual events in one list.' },
      { status: 'shipped', title: 'Case report export', detail: 'PDF, PNG summary card and Markdown generated from the live workspace state.' },
      { status: 'shipped', title: 'Investigation notes with pinned wallet roles', detail: 'Funder, intermediary, bridge and exit roles with notes that flow into the case report.' },
    ],
  },
  {
    id: 'upcoming',
    title: 'Upcoming exclusive features',
    meta: 'In build and planned',
    items: [
      { status: 'upnext', title: 'Token CA / Bundler & Funding Cluster Mode', detail: 'Paste a token address instead of a wallet to see the deployer, the top holders and whether they share a common funding source. A pre-buy check for Solana traders.' },
      { status: 'planned', title: 'One-Click Auto-Trace Summary', detail: 'Follow the largest outflows three to five hops automatically and read a plain breakdown: exchange deposits, bridges, and funds still sitting idle.' },
      { status: 'planned', title: 'X-Ready Snapshot Export', detail: 'A clean, watermarked visual card of a trace path with private notes removed, built to drop straight into X replies and threads.' },
      { status: 'planned', title: 'Dormant Wallet Alerts', detail: 'Watch a flagged address and get a Telegram or in-app alert the moment funds move again.' },
    ],
  },
];