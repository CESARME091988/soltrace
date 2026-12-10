// Known Solana bridge programs. Detection uses the program ids invoked by a
// transaction (including inner instructions) and the parsed `source` label
// Helius returns, so a bridge is recognised even when the transfer goes to an
// order account rather than a labeled address.
export const bridges = [
  {
    id: 'debridge',
    name: 'deBridge DLN',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['DEBRIDGE', 'DLN'],
    programs: ['src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4'],
    explorer: signature => `https://app.debridge.finance/?tx=${signature}`,
    explorerName: 'deBridge',
  },
  {
    id: 'wormhole',
    name: 'Wormhole (Portal)',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['WORMHOLE', 'PORTAL'],
    programs: [
      'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb',
      'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth',
    ],
    explorer: signature => `https://wormholescan.io/#/tx/${signature}?network=Mainnet`,
    explorerName: 'Wormholescan',
  },
  {
    id: 'mayan',
    name: 'Mayan Finance',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['MAYAN'],
    programs: [],
    explorer: signature => `https://explorer.mayan.finance/tx/${signature}`,
    explorerName: 'Mayan explorer',
  },
  {
    id: 'allbridge',
    name: 'Allbridge',
    destinations: 'Ethereum, BNB, Polygon, Tron',
    sources: ['ALLBRIDGE'],
    programs: [],
    explorer: () => 'https://core.allbridge.io/',
    explorerName: 'Allbridge',
  },
  {
    id: 'cctp',
    name: 'Circle CCTP (USDC)',
    destinations: 'Ethereum, Base, Arbitrum, Avalanche, OP Mainnet, Polygon',
    sources: ['CIRCLE_CCTP', 'CCTP'],
    programs: [
      'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd',
      'CCTPiPYPc6AsJuwueEnWgSgucamXDZwBd53dQ11YiKX3',
      'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC',
      'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe',
    ],
    explorer: signature => `https://solscan.io/tx/${signature}`,
    explorerName: 'Solscan',
  },
];

export const bridgeById = id => bridges.find(bridge => bridge.id === id) ?? null;

export function matchBridge(row) {
  const source = String(row?.source ?? '').toUpperCase();
  const programs = row?.programs ?? [];
  return bridges.find(bridge =>
    bridge.programs.some(program => programs.includes(program)) ||
    bridge.sources.some(alias => source.includes(alias))) ?? null;
}

// ── deBridge DLN order decoding ────────────────────────────
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const DEBRIDGE_PROGRAM = 'src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4';
const CREATE_ORDER = '828362be28ce4432';

export const evmChains = {
  1: 'Ethereum',
  10: 'OP Mainnet',
  56: 'BNB Chain',
  137: 'Polygon',
  8453: 'Base',
  42161: 'Arbitrum',
  43114: 'Avalanche',
  59144: 'Linea',
  534352: 'Scroll',
};

function base58ToHex(value) {
  const text = String(value ?? '');
  let n = 0n;
  for (const character of text) {
    const digit = B58.indexOf(character);
    if (digit < 0) return '';
    n = n * 58n + BigInt(digit);
  }
  let hex = n === 0n ? '' : n.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  return '00'.repeat(text.match(/^1*/)[0].length) + hex;
}

const u64le = hex => {
  const bytes = hex.match(/../g) ?? [];
  return BigInt(`0x${bytes.reverse().join('')}`).toString();
};

// A deBridge DLN create_order instruction carries the take offer as
// chainId (u64 big-endian) | length-prefixed 20-byte token | amounts, and the
// destination receiver as a 20-byte address that repeats later in the payload.
export function debridgeOrder(data) {
  const hex = base58ToHex(data);
  if (!hex.startsWith(CREATE_ORDER)) return null;
  let chain = null, cursor = -1;
  for (let i = 16; i + 96 <= hex.length; i += 2) {
    if (hex.slice(i + 8, i + 16) !== '14000000') continue;
    const id = Number(BigInt(`0x${hex.slice(i, i + 8)}`));
    if (!evmChains[id]) continue;
    chain = id;
    cursor = i + 16 + 40;
    break;
  }
  if (!chain) return null;
  let receiver = '';
  for (let i = cursor; i + 48 <= hex.length; i += 2) {
    if (hex.slice(i, i + 8) !== '14000000') continue;
    const candidate = hex.slice(i + 8, i + 48);
    if (/^0{40}$/.test(candidate)) continue;
    if (hex.indexOf(candidate, i + 48) < 0) continue;
    receiver = `0x${candidate}`;
    break;
  }
  return {
    bridge: 'debridge',
    chain,
    chainName: evmChains[chain],
    receiver,
    nonce: u64le(hex.slice(16, 32)),
  };
}

export function rowOrders(instructions = []) {
  return instructions
    .filter(instruction => instruction?.programId === DEBRIDGE_PROGRAM && instruction.data)
    .map(instruction => debridgeOrder(instruction.data))
    .filter(Boolean);
}

export const orderDestination = order => order?.receiver
  ? `${order.chainName ?? 'Destination chain'} · ${order.receiver}`
  : order?.chainName ?? '';