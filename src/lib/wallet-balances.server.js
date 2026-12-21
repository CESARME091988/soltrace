import { secrets } from 'base44:runtime';

const mints = {
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
};

export async function readWalletBalances(wallet) {
  const key = secrets.get('HELIUS_API_KEY');
  if (!key) throw new Error('Wallet balance provider is not configured.');
  const url = new URL('https://mainnet.helius-rpc.com/');
  url.searchParams.set('api-key', key);
  async function once(method, params) {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Wallet balance request failed.');
    const raw = await response.text();
    const { result, error } = JSON.parse(raw);
    if (error || !result) throw new Error('Wallet balance request failed.');
    return { result, raw };
  }
  // One retry, then the asset reports as unavailable. A single provider hiccup
  // must not blank the whole Holdings panel.
  async function rpc(method, params) {
    try { return await once(method, params); }
    catch { await new Promise(resolve => setTimeout(resolve, 400)); return once(method, params); }
  }
  const commitment = 'finalized';
  const sol = rpc('getBalance', [wallet, { commitment }]).then(({ result, raw }) => {
    // Solana encodes its u64 lamport balance as a JSON number. Use the original digits to avoid rounding.
    const digits = raw.match(/"value"\s*:\s*(\d+)\s*}/)?.[1];
    if (!digits || !Number.isInteger(result.value)) throw new Error('Invalid SOL balance.');
    return digits;
  });
  const token = mint => rpc('getTokenAccountsByOwner', [wallet, { mint }, { commitment, encoding: 'jsonParsed' }])
    .then(({ result }) => result.value.reduce((sum, entry) => {
      const amount = entry.account.data.parsed.info.tokenAmount;
      if (amount.decimals !== 6 || !/^\d+$/.test(amount.amount)) throw new Error('Invalid token balance.');
      return sum + BigInt(amount.amount);
    }, 0n).toString());
  const settled = await Promise.allSettled([sol, token(mints.USDT), token(mints.USDC)]);
  const value = index => (settled[index].status === 'fulfilled' ? settled[index].value : null);
  return { SOL: value(0), USDT: value(1), USDC: value(2), checkedAt: new Date().toISOString() };
}