// Known Solana bridge programs. Detection uses the program ids invoked by a
// transaction (including inner instructions) and the parsed `source` label
// Helius returns, so a bridge is recognised even when the transfer goes to an
// order account rather than a labeled address.
//
// One registry drives every detector, the graph, the timeline and the case
// report. deBridge is the first entry: its detection and order decoding are
// unchanged.

export const WORMHOLE_CHAINS = {
  1: 'Solana',
  2: 'Ethereum',
  4: 'BNB Smart Chain',
  5: 'Polygon',
  6: 'Avalanche',
  21: 'Sui',
  22: 'Aptos',
  23: 'Arbitrum',
  24: 'Optimism',
  30: 'Base',
  32: 'Sei',
  38: 'Linea',
  44: 'Unichain',
  47: 'HyperEVM',
  48: 'Monad',
};

export const CCTP_DOMAINS = {
  0: 'Ethereum',
  1: 'Avalanche',
  2: 'OP Mainnet',
  3: 'Arbitrum',
  5: 'Solana',
  6: 'Base',
  7: 'Polygon PoS',
  10: 'Unichain',
  11: 'Linea',
  16: 'Sei',
  17: 'BNB Smart Chain',
  19: 'HyperEVM',
  21: 'Ink',
};

// Mayan's explorer reports the same chain ids, so HyperEVM (47) and the Swift
// v2 destinations resolve here instead of falling through to "chain id 47".
export const MAYAN_CHAINS = {
  1: 'Solana',
  2: 'Ethereum',
  4: 'BNB Smart Chain',
  5: 'Polygon',
  6: 'Avalanche',
  21: 'Sui',
  22: 'Aptos',
  23: 'Arbitrum',
  24: 'Optimism',
  30: 'Base',
  32: 'Sei',
  38: 'Linea',
  44: 'Unichain',
  47: 'HyperEVM',
  48: 'Monad',
};

// Chain ids arrive as numbers, numeric strings or already-human names.
export function chainName(kind, id) {
  if (id === null || id === undefined || id === '') return '';
  if (typeof id === 'string' && !/^\d+$/.test(id)) return id;
  const numeric = Number(id);
  const table = kind === 'cctp' ? CCTP_DOMAINS : kind === 'mayan' ? MAYAN_CHAINS : WORMHOLE_CHAINS;
  return table[numeric] ?? `chain id ${id}`;
}

export const WORMHOLE_TOKEN_BRIDGE = 'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb';
export const WORMHOLE_CORE = 'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth';
export const RELAY_DEPOSITORY = '99vQwtBwYtrqqD9YSXbdum3KBdxPAVxYTaQ3cfnJSrN2';
export const RELAY_VAULT = '7uTT8Xi5RWXzy7h9XL244GRgEycDYDhLjr3ZyNdXi8pZ';
export const MAYAN_DEPOSIT_ADDRESSES = 'GFRP4yXUjvcQemf2zRJN8w9sPNaDk5PyBUQdPHD1AzLp';

export const bridges = [
  {
    id: 'debridge',
    name: 'deBridge DLN',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB',
    sources: ['DEBRIDGE', 'DLN'],
    programs: ['src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4'],
    // A program that takes the user's funds in, as opposed to one that only
    // passes a message. Direction evidence reads this list.
    depositPrograms: ['src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4'],
    explorer: signature => `https://app.debridge.finance/?tx=${signature}`,
    explorerName: 'deBridge',
    lookup: null,
    rank: 0,
  },
  {
    id: 'wormhole',
    name: 'Wormhole',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB Smart Chain, Avalanche, Optimism, Sui, Aptos',
    sources: ['WORMHOLE', 'PORTAL'],
    programs: [WORMHOLE_TOKEN_BRIDGE, WORMHOLE_CORE],
    // Only the Token Bridge moves an asset; the Core Bridge alone is a message.
    transferPrograms: [WORMHOLE_TOKEN_BRIDGE],
    depositPrograms: [WORMHOLE_TOKEN_BRIDGE],
    infrastructure: [WORMHOLE_TOKEN_BRIDGE, WORMHOLE_CORE],
    lookup: 'https://api.wormholescan.io/api/v1/operations?txHash={sig}',
    explorer: signature => `https://wormholescan.io/#/tx/${signature}?network=Mainnet`,
    explorerName: 'Wormholescan',
    rank: 4,
    rail: true,
  },
  {
    id: 'mayan',
    name: 'Mayan',
    destinations: 'Ethereum, Base, Arbitrum, Polygon, BNB Smart Chain, Avalanche, Optimism',
    sources: ['MAYAN'],
    programs: [
      'mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny',
      'BLZRi6frs4X4DNLw56V4EXai1b6QVESN1BhHBTYM9VcY',
      'dkpZqrxHFrhziEMQ931GLtfy11nFkCsfMftH9u6QwBU',
      'Gx9rivpS3YR8pBFwMuP6omYqVxunpLvLkNn7ubNyuZZ5',
      'FC4eXxkyrMPTjiYUpp4EAnkmwMbQyZ6NDCh1kfLn6vsf',
      MAYAN_DEPOSIT_ADDRESSES,
    ],
    // Auction, fee manager and payload writer never move a user's funds alone.
    rolePrograms: [
      '8QJmxZcEzwuYmCPy6XqgN2sHcYCcFq6AEfBMJZZuLo5a',
      '5VtQHnhs2pfVEr68qQsbTRwKh4JV5GTu9mBHgHFxpHeQ',
      'DwMLtdtJqJQkHzNcrdTBuWHJByJfgpKBnvFvzyKdy3cU',
    ],
    // The deposit and forwarder programs receive the user's funds; the auction,
    // fee manager and payload writer only price and route the request.
    depositPrograms: [
      'mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny',
      'BLZRi6frs4X4DNLw56V4EXai1b6QVESN1BhHBTYM9VcY',
      'dkpZqrxHFrhziEMQ931GLtfy11nFkCsfMftH9u6QwBU',
      'Gx9rivpS3YR8pBFwMuP6omYqVxunpLvLkNn7ubNyuZZ5',
      'FC4eXxkyrMPTjiYUpp4EAnkmwMbQyZ6NDCh1kfLn6vsf',
    ],
    infrastructure: [MAYAN_DEPOSIT_ADDRESSES],
    lookup: 'https://explorer-api.mayan.finance/v3/swap/trx/{sig}',
    explorer: signature => `https://explorer.mayan.finance/tx/${signature}`,
    explorerName: 'Mayan explorer',
    rank: 2,
  },
  {
    id: 'relay',
    name: 'Relay',
    destinations: 'Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Smart Chain',
    sources: ['RELAY'],
    programs: [RELAY_DEPOSITORY],
    depositPrograms: [RELAY_DEPOSITORY, RELAY_VAULT],
    infrastructure: [RELAY_DEPOSITORY, RELAY_VAULT],
    // Relay's requests API now needs a key, so enrichment is on-chain only.
    lookup: null,
    explorer: signature => `https://relay.link/transaction/${signature}`,
    explorerName: 'Relay',
    rank: 3,
  },
  {
    id: 'cctp',
    name: 'Circle CCTP',
    destinations: 'Ethereum, Base, Arbitrum, Avalanche, OP Mainnet, Polygon, Unichain, Linea, Sei, BNB Smart Chain',
    sources: ['CIRCLE_CCTP', 'CCTP'],
    programs: [
      'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe',
      'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC',
      'CCTPiPYPc6AsJuwueEnWgSgucamXDZwBd53dQ11YiKX3',
      'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd',
    ],
    depositPrograms: [
      'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe',
      'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC',
      'CCTPiPYPc6AsJuwueEnWgSgucamXDZwBd53dQ11YiKX3',
      'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd',
    ],
    infrastructure: [
      'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe',
      'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC',
      'CCTPiPYPc6AsJuwueEnWgSgucamXDZwBd53dQ11YiKX3',
      'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd',
    ],
    lookup: 'https://iris-api.circle.com/v2/messages/5?transactionHash={sig}',
    explorer: signature => `https://solscan.io/tx/${signature}`,
    explorerName: 'Solscan',
    rank: 5,
    rail: true,
  },
  {
    id: 'allbridge',
    name: 'Allbridge',
    destinations: 'Ethereum, BNB, Polygon, Tron',
    sources: ['ALLBRIDGE'],
    programs: [],
    depositPrograms: [],
    explorer: () => 'https://core.allbridge.io/',
    explorerName: 'Allbridge',
    lookup: null,
    rank: 9,
  },
];

export const BRIDGE_REGISTRY = bridges;

export const bridgeById = id => bridges.find(bridge => bridge.id === id) ?? null;

// Program id -> bridge, first registry entry winning, so deBridge keeps its
// precedence.
const byProgram = new Map();
for (const bridge of bridges) for (const program of bridge.programs ?? []) if (!byProgram.has(program)) byProgram.set(program, bridge);
export const bridgeForProgram = program => byProgram.get(program) ?? null;

const infrastructure = new Set(bridges.flatMap(bridge => bridge.infrastructure ?? []));
export const isBridgeInfrastructure = address => infrastructure.has(address);

export function matchBridge(row) {
  const source = String(row?.source ?? '').toUpperCase();
  const programs = row?.programs ?? [];
  return bridges.find(bridge =>
    bridge.programs.some(program => programs.includes(program)) ||
    bridge.sources.some(alias => source.includes(alias))) ?? null;
}

// Routers wrap a bridge call; the hop belongs to the bridge that moved the funds.
export const ROUTER_PROGRAMS = {
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: 'Jupiter aggregator',
  JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB: 'Jupiter v4',
  JUP3c2Uh3WA4Ng34tw6kPd2G4C5BB21Xo36Je1s32Ph: 'Jupiter v3',
  TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM: 'Titan router',
  D8C8iW6zmoKg5TRr8nQ7h14TMWqQX8FiBdj2ju5MF3wa: 'CPI proxy router',
};

export const routerFor = programs => {
  const hit = (programs ?? []).find(program => ROUTER_PROGRAMS[program]);
  return hit ? ROUTER_PROGRAMS[hit] : '';
};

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

// Destination tokens an order can name, so the take amount reads in whole
// tokens rather than base units.
const evmTokens = {
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': { symbol: 'USDC', decimals: 6 },
  '0xaf88d065e77c8cc2239327c5edb3a432268e5831': { symbol: 'USDC', decimals: 6 },
  '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8': { symbol: 'USDC.e', decimals: 6 },
  '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': { symbol: 'USDC', decimals: 6 },
  '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359': { symbol: 'USDC', decimals: 6 },
  '0x2791bca1f2de4661ed88a30c99a7a9449aa84174': { symbol: 'USDC.e', decimals: 6 },
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { symbol: 'USDC', decimals: 6 },
  '0xdac17f958d2ee523a2206206994597c13d831ec7': { symbol: 'USDT', decimals: 6 },
  '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9': { symbol: 'USDT', decimals: 6 },
  '0x55d398326f99059ff775485246999027b3197955': { symbol: 'USDT', decimals: 18 },
  '0xc2132d05d31c914a87c6611c10748aeb04b58e8f': { symbol: 'USDT', decimals: 6 },
};

export const evmToken = address => evmTokens[String(address ?? '').toLowerCase()] ?? null;

export function base58ToHex(value) {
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
  let chain = null, cursor = -1, tokenAt = -1;
  for (let i = 16; i + 96 <= hex.length; i += 2) {
    if (hex.slice(i + 8, i + 16) !== '14000000') continue;
    const id = Number(BigInt(`0x${hex.slice(i, i + 8)}`));
    if (!evmChains[id]) continue;
    chain = id;
    tokenAt = i + 16;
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
  // giveAmount is what leaves Solana; takeAmount is what the receiver gets on
  // the destination chain, already net of the protocol fee.
  const takeToken = `0x${hex.slice(tokenAt, tokenAt + 40)}`;
  const takeAmount = hex.length >= tokenAt + 104 ? BigInt(`0x${hex.slice(tokenAt + 88, tokenAt + 104)}`).toString() : '';
  return {
    bridge: 'debridge',
    chain,
    chainName: evmChains[chain],
    receiver,
    giveAmount: u64le(hex.slice(16, 32)),
    takeToken,
    takeAmount,
    takeMeta: evmToken(takeToken),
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

// Relay deposits carry a 32-byte order id at bytes 16..48 of the instruction
// data. The row keeps bridge instruction data only, so this stays cheap.
export function relayOrderId(row) {
  const instruction = (row?.ix ?? []).find(entry => entry?.p === RELAY_DEPOSITORY && entry?.d);
  if (!instruction) return '';
  const hex = base58ToHex(instruction.d);
  if (hex.length < 96) return '';
  return hex.slice(32, 96);
}