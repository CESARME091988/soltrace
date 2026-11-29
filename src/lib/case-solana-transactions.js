import { wallet } from '@/components/report/data';

export const binanceHotWallet = '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
export const detourWallet = '7SDuVQ2SkaHBURbxzyXAr8coNcLV2ZuSLkteoRYfQ2fK';
const system = '11111111111111111111111111111111';

// Finalized mainnet records checked through Helius getTransaction (jsonParsed).
export const caseSolanaTransactions = [
  ['0-1', 1793304618, 463010532, '965455100000000', '5YvwLFWubH1ob8JCNDLbPVioC3jtEZ8Maoz5WhNAs5cc8n9V2BjTWbixt6Ny5mddAKkN2SWJUR9y5kzede3ZTqk2'],
  ['0-1', 1793304619, 463010535, '1266700000000', '333sZJXN6DQPBAu9QZBw9cBrkA7KFLRVshPLcekDgag8X2dQVWRpcR9hHKfmxabtfkwFcXeD5ihmP6zqmxtMv3Rc'],
  ['0-1', 1793305580, 463015024, '1266700000000', 'aLaoSjVuU8kjz5UnYxLGviQCEnT5ByStWLuBF4ghpGp62uqAwFpYyLUG5gDuLxXKMY8VBEMk18SRB89178PfxhD'],
  ['0-1', 1793305696, 463015560, '1266700000000', '3w5U9bXj8F61J3cNFwbccVzhscyqWP3NewgtxhmUmZFX9fhVDNosjBQtMi1pdpKRrdVtmGzXUDpzfEBbhQffNXap'],
  ['0-1', 1793306009, 463017014, '1266700000000', '2z7xv3JU6BCGSFkCtaovquFxn9BhfyL7WK7hmxjj2FtokMxEk1yfnVHfzDmBDQiZ2VZjr4dgwTApRuD4dZ5WhkeC'],
  ['1-10', 1793544622, 464131846, '1225232561376', '5XjH9DaKH4emTriTT4ZwVrLYEs9Rwco6h61xvqwqsPWhjjQ737d96JPBn3vcMpRYpJ6P9uP82p6Pct9AYdSzuVQM'],
].map(([routeId, timestamp, slot, lamports, signature], index) => {
  const from = routeId === '0-1' ? binanceHotWallet : wallet;
  const to = routeId === '0-1' ? wallet : detourWallet;
  const time = new Date(timestamp * 1000).toISOString();
  return { id: `tx-${index}`, routeId, signature, from, to, lamports, time, label: `${time.slice(11,19)} UTC`, details: {
    slot, blockTime: timestamp,
    transaction: { message: { accountKeys: [{ pubkey: from, signer: true, writable: true }, { pubkey: to, signer: false, writable: true }, { pubkey: system, signer: false, writable: false }], instructions: [{ program: 'system', programId: system, parsed: { type: 'transfer', info: { source: from, destination: to, lamports } } }] } },
    meta: { err: null, fee: 5000, innerInstructions: [] },
  } };
});