import { validWallet } from '@/lib/trace-model';
import { SOL_MINT, quoteSymbols } from '@/lib/trace-memecoin';

const pump = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const pumpSwap = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const isQuote = token => Object.hasOwn(quoteSymbols, token);

function add(balances, token, units, decimals, sign = 1n) {
  if ((token !== 'SOL' && !validWallet(token)) || !/^-?\d{1,30}$/.test(String(units)) || (typeof units === 'number' && !Number.isSafeInteger(units)) || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) return;
  const current = balances.get(token);
  if (!current || current.decimals === decimals) balances.set(token, { token, units: (current?.units ?? 0n) + BigInt(units) * sign, decimals });
}

function tradeFrom(balances, details) {
  const changed = [...balances.values()].filter(entry => entry.units !== 0n);
  const tokens = changed.filter(entry => !isQuote(entry.token));
  if (tokens.length !== 1) return null;
  const [token] = tokens;
  const quotes = changed.filter(entry => isQuote(entry.token));
  if (quotes.length !== 1 || (quotes[0].units > 0n) === (token.units > 0n)) return null;
  const absolute = entry => ({ ...entry, units: String(entry.units < 0n ? -entry.units : entry.units) });
  return { ...details, mint: token.token, side: token.units > 0n ? 'buy' : 'sell', size: absolute(token), quote: absolute(quotes[0]) };
}

export function memecoinTrades(tx) {
  if (tx.transactionError || !validWallet(tx.feePayer)) return [];
  const invoked = new Set((tx.instructions ?? []).flatMap(ix => [ix.programId, ...(ix.innerInstructions ?? []).map(inner => inner.programId)]));
  const venue = invoked.has(pumpSwap) && invoked.has(pump) ? 'Pump.fun / PumpSwap' : invoked.has(pumpSwap) ? 'PumpSwap' : invoked.has(pump) ? 'Pump.fun' : null;
  if (!venue) return [];
  const wallet = tx.feePayer;
  const slot = Number.isSafeInteger(tx.slot) ? tx.slot : 0;
  const swap = tx.events?.swap;
  const parsed = new Map();
  for (const [sign, tokens, native] of [[-1n, swap?.tokenInputs, swap?.nativeInput], [1n, swap?.tokenOutputs, swap?.nativeOutput]]) {
    for (const entry of tokens ?? []) if (entry.userAccount === wallet) add(parsed, entry.mint, entry.rawTokenAmount?.tokenAmount, entry.rawTokenAmount?.decimals, sign);
    if (native?.account === wallet) add(parsed, 'SOL', native.amount, 9, sign);
  }
  const parsedTrade = tradeFrom(parsed, { wallet, venue, slot, evidence: 'swap' });
  if (parsedTrade) return [parsedTrade];
  if (!['SWAP', 'BUY', 'SELL'].includes(tx.type)) return [];
  const balances = new Map();
  for (const account of tx.accountData ?? []) {
    if (account.account === wallet && Number.isSafeInteger(account.nativeBalanceChange) && Number.isSafeInteger(tx.fee)) add(balances, 'SOL', BigInt(account.nativeBalanceChange) + BigInt(tx.fee), 9);
    for (const entry of account.tokenBalanceChanges ?? []) if (entry.userAccount === wallet) add(balances, entry.mint, entry.rawTokenAmount?.tokenAmount, entry.rawTokenAmount?.decimals);
  }
  // A wrapped SOL account can change along with its owner's SOL balance; compare their combined net movement.
  const wrapped = balances.get(SOL_MINT);
  if (wrapped?.decimals === 9) { balances.delete(SOL_MINT); add(balances, 'SOL', wrapped.units, 9); }
  const inferred = tradeFrom(balances, { wallet, venue, slot, evidence: 'balance' });
  return inferred ? [inferred] : [];
}