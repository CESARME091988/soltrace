// Cross-chain follow-up configuration and the fixed chain, token and
// infrastructure tables. Nothing here is user input: destinations are matched
// against these lists, never trusted from a symbol string.
import { toChecksumAddress } from '@/lib/keccak';

export const crossChain = {
  enabled: true,
  relayInference: false,
  maxDepth: 2,
  defaultDepth: 1,
};

// Only these destinations get an EVM follow-up. Any other chain keeps the
// Solana-side detail and no follow-up.
export const EVM_CHAINS = {
  1: {
    id: 1,
    name: 'Ethereum',
    badge: 'ETH',
    native: 'ETH',
    nativeDecimals: 18,
    explorer: 'https://etherscan.io',
    explorerName: 'Etherscan',
    rpcs: ['https://ethereum.publicnode.com', 'https://eth.llamarpc.com'],
    blockscout: 'https://eth.blockscout.com',
    routescan: 'https://api.routescan.io/v2/network/mainnet/evm/1/etherscan/api',
  },
  8453: {
    id: 8453,
    name: 'Base',
    badge: 'BASE',
    native: 'ETH',
    nativeDecimals: 18,
    explorer: 'https://basescan.org',
    explorerName: 'Basescan',
    rpcs: ['https://base-rpc.publicnode.com', 'https://mainnet.base.org'],
    blockscout: '',
    routescan: '',
  },
  42161: {
    id: 42161,
    name: 'Arbitrum One',
    badge: 'ARB',
    native: 'ETH',
    nativeDecimals: 18,
    explorer: 'https://arbiscan.io',
    explorerName: 'Arbiscan',
    rpcs: ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc'],
    blockscout: '',
    routescan: '',
  },
};

export const SUPPORTED_CHAIN_IDS = [1, 8453, 42161];

const CHAIN_ALIASES = {
  ethereum: 1, eth: 1, mainnet: 1, '1': 1,
  base: 8453, '8453': 8453,
  arbitrum: 42161, 'arbitrum one': 42161, arb: 42161, '42161': 42161,
};

export function chainIdFor(name) {
  if (name == null || name === '') return null;
  if (typeof name === 'number') return CHAIN_ALIASES[String(name)] ?? null;
  const key = String(name).trim().toLowerCase();
  return CHAIN_ALIASES[key] ?? null;
}

export const chainNameFor = id => EVM_CHAINS[id]?.name ?? '';

export const explorerTxUrl = (chainId, hash) => {
  const chain = EVM_CHAINS[chainId];
  return chain && hash ? `${chain.explorer}/tx/${hash}` : '';
};

export const explorerAddressUrl = (chainId, address) => {
  const chain = EVM_CHAINS[chainId];
  return chain && address ? `${chain.explorer}/address/${address}` : '';
};

// Verified token allowlist, keyed by chain + contract. A symbol string alone is
// never enough to call something USDC.
export const VERIFIED_TOKENS = [
  { chainId: 1, symbol: 'USDC', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
  { chainId: 1, symbol: 'USDT', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
  { chainId: 1, symbol: 'DAI', address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
  { chainId: 1, symbol: 'WETH', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 },
  { chainId: 8453, symbol: 'USDC', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
  { chainId: 8453, symbol: 'USDT', address: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2', decimals: 6 },
  { chainId: 8453, symbol: 'DAI', address: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', decimals: 18 },
  { chainId: 8453, symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 },
  { chainId: 42161, symbol: 'USDC', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
  { chainId: 42161, symbol: 'USDT', address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
  { chainId: 42161, symbol: 'DAI', address: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', decimals: 18 },
  { chainId: 42161, symbol: 'WETH', address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', decimals: 18 },
];

const TOKEN_INDEX = new Map(VERIFIED_TOKENS.map(token => [`${token.chainId}:${token.address.toLowerCase()}`, token]));

export const verifiedToken = (chainId, address) =>
  TOKEN_INDEX.get(`${Number(chainId)}:${String(address ?? '').toLowerCase()}`) ?? null;

export const allowlistedAddresses = chainId =>
  new Set(VERIFIED_TOKENS.filter(token => token.chainId === Number(chainId)).map(token => token.address.toLowerCase()));

// Infrastructure contracts are labelled, never expanded into hops.
export const INFRASTRUCTURE = {
  '0x4cd00e387622c35bdbb9b4c962c136462338bc31': 'Relay depository',
  '0x9008d19f58aabd9ed0d60971565aa8510560ab41': 'CoW settlement',
  '0xba3cb449bd2b4adddbc894d8697f5170800eadec': 'CoW EthFlow',
};

export const infrastructureLabel = address => INFRASTRUCTURE[String(address ?? '').toLowerCase()] ?? '';
export const isInfrastructure = address => !!infrastructureLabel(address);

export const shortAddress = address => {
  const value = String(address ?? '');
  return value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
};

// Destination detail for a hop, or null when the chain has no EVM follow-up.
export function evmDestination(chainName, address) {
  const chainId = chainIdFor(chainName);
  if (!chainId || !EVM_CHAINS[chainId]) return null;
  const clean = String(address ?? '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(clean)) return { chainId, chainName: EVM_CHAINS[chainId].name, address: '', addressShort: '', isContract: null };
  const checksummed = toChecksumAddress(clean);
  return {
    chainId,
    chainName: EVM_CHAINS[chainId].name,
    address: checksummed,
    addressShort: shortAddress(checksummed),
    isContract: null,
  };
}

export const RELAY_FALLBACK = 'Bridge transfer detected via Relay. Destination details unavailable.';