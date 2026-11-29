export const circleNetworks = { 0: 'Ethereum', 1: 'Avalanche', 2: 'OP Mainnet', 3: 'Arbitrum', 4: 'Noble', 6: 'Base', 7: 'Polygon PoS', 8: 'Sui', 9: 'Aptos', 10: 'Unichain' };

const explorerBases = {
  0: 'https://etherscan.io/tx/',
  1: 'https://snowtrace.io/tx/',
  2: 'https://optimistic.etherscan.io/tx/',
  3: 'https://arbiscan.io/tx/',
  4: 'https://www.mintscan.io/noble/tx/',
  6: 'https://basescan.org/tx/',
  7: 'https://polygonscan.com/tx/',
  8: 'https://suiscan.xyz/mainnet/tx/',
  9: 'https://explorer.aptoslabs.com/txn/',
  10: 'https://unichain.blockscout.com/tx/',
};

export function circleMintExplorer(network, hash) {
  const domain = Object.keys(circleNetworks).find(key => circleNetworks[key] === network);
  const pattern = domain === '4' ? /^[a-f0-9]{64}$/i : domain === '8' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ : /^0x[a-f0-9]{64}$/i;
  if (domain === undefined || !pattern.test(hash)) return null;
  return `${explorerBases[domain]}${hash}${domain === '9' ? '?network=mainnet' : ''}`;
}