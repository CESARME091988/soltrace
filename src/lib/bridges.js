// Known Solana bridge programs. Detection uses the parsed transaction `source`
// label Helius returns and the program ids invoked, so adding a bridge is one
// row here. Destination chains are the ones the bridge routes to most often;
// the exact chain is confirmed on the bridge's own explorer.
export const bridges = [
  {
    id: 'wormhole',
    name: 'Wormhole (Portal)',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['WORMHOLE', 'PORTAL'],
    programs: [
      'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb',
      'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth',
    ],
    explorer: signature => `https://wormholescan.io/#/tx/${signature}?network=Mainnet`,
    explorerName: 'Wormholescan',
  },
  {
    id: 'debridge',
    name: 'deBridge DLN',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['DEBRIDGE', 'DLN'],
    programs: [],
    explorer: signature => `https://app.debridge.finance/?tx=${signature}`,
    explorerName: 'deBridge',
  },
  {
    id: 'mayan',
    name: 'Mayan Finance',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['MAYAN'],
    programs: [],
    explorer: signature => `https://explorer.mayan.finance/tx/${signature}`,
    explorerName: 'Mayan explorer',
  },
  {
    id: 'allbridge',
    name: 'Allbridge',
    destinations: 'Ethereum, BNB, Polygon, Tron',
    sources: ['ALLBRIDGE'],
    programs: [],
    explorer: signature => `https://core.allbridge.io/`,
    explorerName: 'Allbridge',
  },
  {
    id: 'cctp',
    name: 'Circle CCTP (USDC)',
    destinations: 'Ethereum, Base, Arbitrum, Avalanche, OP Mainnet, Polygon',
    sources: ['CIRCLE_CCTP', 'CCTP'],
    programs: [
      'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd',
      'CCTPiPYPc6AsJuwueEnWgSgucamXDZwBd53dQ11YiKX3',
      'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC',
      'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe',
    ],
    explorer: signature => `https://solscan.io/tx/${signature}`,
    explorerName: 'Solscan',
  },
];

export const bridgeById = id => bridges.find(bridge => bridge.id === id) ?? null;

export function matchBridge(row) {
  const source = String(row?.source ?? '').toUpperCase();
  const programs = row?.programs ?? [];
  return bridges.find(bridge =>
    bridge.programs.some(program => programs.includes(program)) ||
    bridge.sources.some(alias => source.includes(alias))) ?? null;
}