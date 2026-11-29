export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const quoteSymbols = { SOL: 'SOL', [SOL_MINT]: 'WSOL', EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'USDC', Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'USDT' };

export function groupMemecoinDetours(rows, accounts, root) {
  const groups = new Map();
  for (const row of rows) for (const trade of row.memecoinTrades ?? []) {
    if (trade.wallet !== root && !accounts.has(trade.wallet)) continue;
    const key = `${trade.wallet}:${trade.mint}`;
    if (!groups.has(key)) groups.set(key, { key, wallet: trade.wallet, mint: trade.mint, trades: [] });
    groups.get(key).trades.push({ ...trade, sig: row.sig, time: row.time });
  }
  const result = [...groups.values()];
  for (const group of result) {
    group.trades.sort((a, b) => a.slot - b.slot || (a.time ?? 0) - (b.time ?? 0));
    const firstBuy = group.trades.find(trade => trade.side === 'buy');
    const laterSell = firstBuy && group.trades.find(trade => trade.side === 'sell' && (trade.slot && firstBuy.slot ? trade.slot > firstBuy.slot : trade.time > firstBuy.time));
    group.status = laterSell ? 'Buy and later sell observed' : firstBuy ? (group.trades.some(trade => trade.side === 'sell') ? 'Buy and sell observed, sequence not established' : 'Buy observed, no sell in retrieved history') : 'Sell observed, no buy in retrieved history';
  }
  return result.sort((a, b) => (b.trades.at(-1).time ?? 0) - (a.trades.at(-1).time ?? 0));
}