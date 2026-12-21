import { formatUnits } from '@/components/Amount';

const assets = [['SOL', 9], ['USDT', 6], ['USDC', 6]];
// A balance the provider did not return reads as unavailable, never as zero.
export const walletBalanceAmounts = balances => assets.map(([symbol, decimals]) => `${balances[symbol] == null ? '—' : formatUnits(balances[symbol], decimals)} ${symbol}`);
export const walletBalanceTime = balances => new Date(balances.checkedAt).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';