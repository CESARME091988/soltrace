import { formatUnits } from '@/components/Amount';
import { groupMemecoinDetours, quoteSymbols } from '@/lib/trace-memecoin';
import { utc } from '@/lib/trace-model';

export function writeMemecoinEvidence(view, { heading, text, keepTogether }) {
  const groups = groupMemecoinDetours(view.rows, view.accounts, view.root);
  const mono = { mono: true };
  keepTogether(5);
  heading('Memecoin detour evidence');
  text('Scope: Pump.fun and PumpSwap activity where a traced wallet paid the transaction fee.');
  text('A later sell is a lead, not proof that the same tokens were sold.');
  if (!groups.length) text('No matching memecoin swaps were found in the retrieved history.');
  for (const group of groups) {
    keepTogether(9);
    text(`${group.status} | ${group.trades.length} ${group.trades.length === 1 ? 'trade' : 'trades'}`, { bold: true });
    text(`Wallet: ${group.wallet}`, mono);
    text(`Mint: ${group.mint}`, mono);
    for (const trade of group.trades) {
      keepTogether(6);
      const buy = trade.side === 'buy';
      const inferred = trade.evidence === 'balance';
      const quoteLabel = inferred ? (buy ? 'Net outflow' : 'Net inflow') : (buy ? 'Spent' : 'Received');
      text(`${buy ? 'Buy' : 'Sell'} | ${trade.venue} | ${utc(trade.time)}${trade.slot ? ` | Slot ${trade.slot}` : ''}`, { bold: true });
      text(`Signature: ${trade.sig}`, mono);
      text(`${buy ? 'Tokens received' : 'Tokens sent'}: ${formatUnits(trade.size.units, trade.size.decimals)}`, mono);
      text(`${quoteLabel}: ${formatUnits(trade.quote.units, trade.quote.decimals)} ${quoteSymbols[trade.quote.token]}`, mono);
      text(inferred ? 'Inferred from net balance changes, which can include rent or other movements.' : 'Parsed swap.');
    }
  }
}