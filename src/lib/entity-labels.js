// Entity label vocabulary plus the curated seed set. The same rows are stored in
// the EntityLabel collection so the table can grow without a code change.
export const labelCategories = {
  cex_hot: { label: 'CEX hot wallet', tone: 'gold' },
  cex_deposit: { label: 'CEX deposit', tone: 'amber' },
  bridge: { label: 'Bridge', tone: 'violet' },
  dex_pool: { label: 'DEX pool', tone: 'cyan' },
  protocol: { label: 'Protocol', tone: 'slate' },
  scam: { label: 'Flagged scam', tone: 'red' },
  user_defined: { label: 'User label', tone: 'emerald' },
};

export const categoryOptions = Object.entries(labelCategories).map(([value, meta]) => ({ value, ...meta }));

export const categoryLabel = category => labelCategories[category]?.label ?? 'Unlabeled';
export const categoryTone = category => labelCategories[category]?.tone ?? 'slate';
export const isCexCategory = category => category === 'cex_hot' || category === 'cex_deposit';

const arkham = address => `https://arkm.com/explorer/address/${address}`;

export const seedLabels = [
  { address: '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', chain: 'solana', entity: 'Binance', category: 'cex_hot', source: 'Whale Alert', source_url: arkham('5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9') },
  { address: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', chain: 'solana', entity: 'Binance', category: 'cex_hot', source: 'Arkham', source_url: arkham('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM') },
  { address: 'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5', chain: 'solana', entity: 'Kraken', category: 'cex_hot', source: 'Arkham', source_url: arkham('FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5') },
  { address: 'BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6', chain: 'solana', entity: 'KuCoin', category: 'cex_hot', source: 'Arkham', source_url: arkham('BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6') },
  { address: 'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb', chain: 'solana', entity: 'Wormhole Token Bridge', category: 'bridge', source: 'Wormhole', source_url: 'https://wormholescan.io/' },
  { address: 'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth', chain: 'solana', entity: 'Wormhole Core', category: 'bridge', source: 'Wormhole', source_url: 'https://wormholescan.io/' },
  { address: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4', chain: 'solana', entity: 'Jupiter aggregator', category: 'protocol', source: 'Jupiter', source_url: 'https://jup.ag/' },
  { address: '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', chain: 'solana', entity: 'Raydium AMM v4', category: 'dex_pool', source: 'Raydium', source_url: 'https://raydium.io/' },
  { address: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', chain: 'solana', entity: 'Orca Whirlpools', category: 'dex_pool', source: 'Orca', source_url: 'https://www.orca.so/' },
  { address: 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo', chain: 'solana', entity: 'Meteora DLMM', category: 'dex_pool', source: 'Meteora', source_url: 'https://meteora.ag/' },
  { address: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', chain: 'solana', entity: 'Pump.fun', category: 'protocol', source: 'Pump.fun', source_url: 'https://pump.fun/' },
];

// address -> label. Private labels win over the curated table.
export function labelIndex(publicLabels = [], privateLabels = []) {
  const index = new Map();
  for (const label of publicLabels) if (label?.address) index.set(label.address, { ...label, private: false });
  for (const label of privateLabels) if (label?.address) index.set(label.address, { ...label, private: true });
  return index;
}