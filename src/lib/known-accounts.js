// Known Solana service accounts: protocol programs, pool vault authorities,
// routers, aggregators, fee wallets and system programs.
//
// This is the one list to extend. An address here is treated as infrastructure,
// never as a cluster wallet: it is filtered out of the cluster list, moved to the
// "Service / protocol accounts" section, and shown as a small grey tag next to
// the address in the transfers table, the graph and the handoff brief.
import { ROUTER_PROGRAMS, bridges } from '@/lib/bridges';

export const knownAccountCategories = {
  dex_pool: 'DEX pool',
  vault_authority: 'Vault authority',
  router: 'Router',
  aggregator: 'Aggregator',
  wallet_fees: 'Fee wallet',
  bridge: 'Bridge',
  cex: 'CEX',
  system: 'System program',
};

// Categories whose invocation makes a transaction a swap or a routed trade.
export const swapCategories = new Set(['dex_pool', 'aggregator', 'router']);

const dexAndVault = [
  // Raydium
  { address: '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', label: 'Raydium AMM v4', category: 'dex_pool', tag: 'Raydium AMM' },
  { address: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', label: 'Raydium AMM v4 authority', category: 'vault_authority', tag: 'Raydium vault' },
  { address: 'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C', label: 'Raydium CPMM', category: 'dex_pool', tag: 'Raydium CPMM' },
  { address: 'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL', label: 'Raydium CPMM vault authority', category: 'vault_authority', tag: 'Raydium vault' },
  { address: 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK', label: 'Raydium CLMM', category: 'dex_pool', tag: 'Raydium CLMM' },
  // Other venues whose vault authorities show up as swap counterparties
  { address: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', label: 'Orca Whirlpools', category: 'dex_pool', tag: 'Orca' },
  { address: 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo', label: 'Meteora DLMM', category: 'dex_pool', tag: 'Meteora' },
  { address: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', label: 'Pump.fun', category: 'dex_pool', tag: 'Pump.fun' },
];

const routersAndAggregators = [
  { address: 'ARu4n5mFdZogZAravu7CcizaojWnS6oqka37gdLT5SZn', label: 'OKX DEX router', category: 'router', tag: 'OKX router' },
  ...Object.entries(ROUTER_PROGRAMS).map(([address, label]) => ({
    address,
    label,
    category: label.toLowerCase().includes('router') ? 'router' : 'aggregator',
    tag: label.replace(/ aggregator$/i, '').replace(/ v\d$/i, ''),
  })),
];

const feeWallets = [
  { address: '9yj3zvLS3fDMqi1F8zhkaWfq8TZpZWHe6cz1Sgt7djXf', label: 'Phantom fee wallet', category: 'wallet_fees', tag: 'Phantom fees' },
];

const systemPrograms = [
  { address: '11111111111111111111111111111111', label: 'System Program', category: 'system', tag: 'System program' },
  { address: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', label: 'Token Program', category: 'system', tag: 'Token program' },
  { address: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', label: 'Token-2022 Program', category: 'system', tag: 'Token-2022' },
  { address: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', label: 'Associated Token Program', category: 'system', tag: 'Token program' },
  { address: 'ComputeBudget111111111111111111111111111111', label: 'Compute Budget', category: 'system', tag: 'Compute budget' },
  { address: 'So11111111111111111111111111111111111111112', label: 'Wrapped SOL mint', category: 'system', tag: 'wSOL' },
];

const bridgePrograms = bridges.flatMap(bridge =>
  (bridge.programs ?? []).map(address => ({ address, label: bridge.name, category: 'bridge', tag: bridge.name })));

export const knownAccounts = [...dexAndVault, ...routersAndAggregators, ...feeWallets, ...systemPrograms, ...bridgePrograms];

// First entry for an address wins, so a curated label beats a derived one.
const index = new Map();
for (const entry of knownAccounts) if (!index.has(entry.address)) index.set(entry.address, entry);

export const knownAccountList = [...index.values()];
export const knownAccount = address => index.get(address) ?? null;
export const knownTag = address => index.get(address)?.tag ?? '';
export const isKnownAccount = address => index.has(address);

// Programs whose invocation marks a transaction as a swap or a routed trade.
export const swapPrograms = new Set(knownAccountList
  .filter(entry => swapCategories.has(entry.category))
  .map(entry => entry.address));

// The wrapped SOL mint is never the "token contract" of a wallet.
export const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112';