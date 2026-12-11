// Entity label vocabulary plus the curated seed set. The same rows are stored in
// the EntityLabel collection so the table can grow without a code change; the
// seed rows below are also applied at read time, so a fresh database still
// labels every node, timeline row and report.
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
const solscan = address => `https://solscan.io/account/${address}`;
const curated = 'SolTrace curated';

export const seedLabels = [
  // CEX hot wallets
  { address: 'BmDYcavQw3hKZAvXQt5QMkj5dBtpmhCCGJkH26SRkPxA', chain: 'solana', entity: 'Gate.io hot wallet', category: 'cex_hot', source: curated, source_url: arkham('BmDYcavQw3hKZAvXQt5QMkj5dBtpmhCCGJkH26SRkPxA') },
  { address: '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', chain: 'solana', entity: 'Binance', category: 'cex_hot', source: 'Whale Alert', source_url: arkham('5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9') },
  { address: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', chain: 'solana', entity: 'Binance', category: 'cex_hot', source: 'Arkham', source_url: arkham('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM') },
  { address: '2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf244TDqeFj7', chain: 'solana', entity: 'Binance', category: 'cex_hot', source: curated, source_url: arkham('2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf244TDqeFj7') },
  { address: 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS', chain: 'solana', entity: 'Coinbase', category: 'cex_hot', source: curated, source_url: arkham('H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS') },
  { address: 'GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE', chain: 'solana', entity: 'Coinbase', category: 'cex_hot', source: curated, source_url: arkham('GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE') },
  { address: '5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD', chain: 'solana', entity: 'OKX', category: 'cex_hot', source: curated, source_url: arkham('5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD') },
  { address: 'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5', chain: 'solana', entity: 'Kraken', category: 'cex_hot', source: 'Arkham', source_url: arkham('FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5') },
  { address: 'BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6', chain: 'solana', entity: 'KuCoin', category: 'cex_hot', source: 'Arkham', source_url: arkham('BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6') },
  // Bridges and their programs
  { address: 'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb', chain: 'solana', entity: 'Wormhole Token Bridge', category: 'bridge', source: 'Wormhole', source_url: 'https://wormholescan.io/' },
  { address: 'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth', chain: 'solana', entity: 'Wormhole Core', category: 'bridge', source: 'Wormhole', source_url: 'https://wormholescan.io/' },
  { address: 'src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4', chain: 'solana', entity: 'deBridge DLN', category: 'bridge', source: 'deBridge', source_url: solscan('src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4') },
  { address: 'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd', chain: 'solana', entity: 'Circle CCTP', category: 'bridge', source: 'Circle', source_url: solscan('CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd') },
  { address: 'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC', chain: 'solana', entity: 'Circle CCTP v2', category: 'bridge', source: 'Circle', source_url: solscan('CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC') },
  { address: 'mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny', chain: 'solana', entity: 'Mayan bridge program', category: 'bridge', source: 'Mayan', source_url: solscan('mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny') },
  { address: '99vQwtBwYtrqqD9YSXbdum3KBdxPAVxYTaQ3cfnJSrN2', chain: 'solana', entity: 'Relay depository', category: 'bridge', source: 'Relay', source_url: solscan('99vQwtBwYtrqqD9YSXbdum3KBdxPAVxYTaQ3cfnJSrN2') },
  { address: '7uTT8Xi5RWXzy7h9XL244GRgEycDYDhLjr3ZyNdXi8pZ', chain: 'solana', entity: 'Bridge program account', category: 'bridge', source: 'Relay', source_url: solscan('7uTT8Xi5RWXzy7h9XL244GRgEycDYDhLjr3ZyNdXi8pZ') },
  // Programs and pools
  { address: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4', chain: 'solana', entity: 'Jupiter aggregator', category: 'protocol', source: 'Jupiter', source_url: 'https://jup.ag/' },
  { address: '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', chain: 'solana', entity: 'Raydium AMM v4', category: 'dex_pool', source: 'Raydium', source_url: 'https://raydium.io/' },
  { address: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', chain: 'solana', entity: 'Orca Whirlpools', category: 'dex_pool', source: 'Orca', source_url: 'https://www.orca.so/' },
  { address: 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo', chain: 'solana', entity: 'Meteora DLMM', category: 'dex_pool', source: 'Meteora', source_url: 'https://meteora.ag/' },
  { address: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', chain: 'solana', entity: 'Pump.fun', category: 'protocol', source: 'Pump.fun', source_url: 'https://pump.fun/' },
];

// address -> label. Seed rows first, then the stored table, then private labels.
export function labelIndex(publicLabels = [], privateLabels = []) {
  const index = new Map();
  for (const label of seedLabels) if (label?.address) index.set(label.address, { ...label, private: false });
  for (const label of publicLabels) if (label?.address) index.set(label.address, { ...label, private: false });
  for (const label of privateLabels) if (label?.address) index.set(label.address, { ...label, private: true });
  return index;
}