import { wallet, chains, events } from '@/components/report/data';

export const caseRows = [['Binance 2','Five reported hot-wallet transfers, 20:10:18 to 20:33:29 UTC.',0,1],['Listed wallet','Received approximately 970,521 SOL on October 29.',1,1],['USDC swaps','Small batches swapped every few minutes.',2,1],['Circle CCTP','Over 300 transfers; at least 31.2M USDC. Median receipt-to-burn time under two minutes.',3,1],...['Ethereum · 28.26M','Avalanche · 2.7M','Arbitrum · 0.23M','Base · 0.7M','Polygon · 0.01M'].map((s,i)=>[s,'Reported destination: '+s+' USDC.',4,i]),['Memecoin detour','Secondary branch attributed to Anceta research in the case brief.',2,3],['7SDu…Q2fK','18,573 SOL received in ten transfers.',2,4],['35 wallets','17,351 SOL forwarded; 27 wallets received 500 SOL each.',3,4]];
export const caseConnections = [[0,1],[1,2],[2,3],...[4,5,6,7,8].map(i=>[3,i]),[1,9],[1,10],[10,11]];
const graph = {
  nodes: caseRows.map(([label, , x, y], i) => ({ id: String(i), label, x: x * 190, y: y * 74, members: i === 1 ? [wallet] : [] })),
  edges: caseConnections.map(([a,b]) => ({ source: String(a), target: String(b), label: '' })),
};
export function caseShare(tier, node) {
  const detail = node == null ? null : caseRows[node];
  return {
    title: detail ? `Binance case file: ${detail[0]}` : 'Binance hot wallet case file', wallet, members: [],
    summary: detail ? `${detail[0]}: ${detail[1]}` : 'The Binance case brief reports $6.3B stolen across 11 blockchains. About 970,521 SOL went to the listed Solana wallet.',
    facts: detail ? ['This is a reported flow, not independently verified in this view.', 'The address below is the listed Solana wallet for this case.'] : [chains.map(([name, amount]) => `${name}: ${amount}`).join(' · '), 'Nov. 29 case snapshot: $2.35B in linked wallets; $2.85B frozen or seized. Not a live feed.'],
    steps: tier !== 'snapshot' ? caseRows.map(([name, text]) => `${name}: ${text}`) : [],
    narrative: tier === 'full' ? [...events.slice(0, 6).map(([time, chain, label, detail]) => `${time === 'Time unspecified' ? time : `${time} UTC`} · ${chain} · ${label}. ${detail}`), 'The bridge destinations are reported observations, not proof of final ownership or where all funds ended.'] : [],
    graph: tier !== 'snapshot' ? graph : null,
  };
}