// EVM data layer: JSON-RPC for balances, nonce and code (never an indexer for
// balances), Etherscan V2 for history with Blockscout, Routescan and Alchemy as
// fallbacks. Ordered providers, per-provider circuit breaker, bounded lists and
// TTL caching on the CrossChainCache entity.
import { EVM_CHAINS, VERIFIED_TOKENS, verifiedToken, allowlistedAddresses } from '@/lib/cross-chain-config';
import { secrets } from 'base44:runtime';

const RPC_TIMEOUT = 6000;
const breakers = new Map();
const allowlistVerified = new Set();

const cacheEntity = context => context.getBase44().asServiceRole.entities.CrossChainCache;

export async function cacheRead(context, key) {
  try {
    const rows = await cacheEntity(context).filter({ cache_key: key }, { limit: 1 });
    const row = rows.items?.[0] ?? (Array.isArray(rows) ? rows[0] : null);
    if (!row) return null;
    if (Date.parse(row.expires_at) <= Date.now()) return null;
    return row.payload ?? null;
  } catch {
    return null;
  }
}

export async function cacheWrite(context, key, kind, payload, ttlMs) {
  try {
    const store = cacheEntity(context);
    const expires_at = new Date(Date.now() + ttlMs).toISOString();
    const rows = await store.filter({ cache_key: key }, { limit: 1 }).catch(() => ({ items: [] }));
    const row = rows.items?.[0];
    if (row?.id) await store.update(row.id, { payload, expires_at, kind });
    else await store.create({ cache_key: key, kind, payload, expires_at });
  } catch {
    // Cache is an optimisation: the caller already has the value.
  }
}

export const BALANCE_TTL = 60 * 1000;
export const HISTORY_TTL = 10 * 60 * 1000;
export const HISTORY_LONG_TTL = 24 * 60 * 60 * 1000;
export const TOKEN_TTL = 30 * 24 * 60 * 60 * 1000;

// ── JSON-RPC ───────────────────────────────────────────────
const ALCHEMY_HOSTS = { 1: 'eth-mainnet', 8453: 'base-mainnet', 42161: 'arb-mainnet' };

// The keyed Alchemy endpoint comes first, then the public nodes. The key stays
// server-side; every chain resolves the same ordered list.
function rpcUrls(chainId) {
  const chain = EVM_CHAINS[chainId];
  if (!chain) return [];
  const key = secrets.get('ALCHEMY_API_KEY');
  const host = ALCHEMY_HOSTS[chainId];
  return [...(key && host ? [`https://${host}.g.alchemy.com/v2/${key}`] : []), ...chain.rpcs];
}

export async function rpc(chainId, method, params) {
  if (!EVM_CHAINS[chainId]) return null;
  for (const url of rpcUrls(chainId)) {
    const key = `${chainId}:${url}`;
    const breaker = breakers.get(key) ?? { failures: 0, until: 0 };
    if (breaker.until > Date.now()) continue;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(RPC_TIMEOUT),
      });
      if (!response.ok) throw new Error(`rpc ${response.status}`);
      const json = await response.json();
      if (json.error) throw new Error(json.error.message ?? 'rpc error');
      breakers.set(key, { failures: 0, until: 0 });
      return json.result ?? null;
    } catch {
      breakers.set(key, { failures: breaker.failures + 1, until: Date.now() + (breaker.failures >= 1 ? 60000 : 0) });
    }
  }
  return null;
}

const hexToBigInt = value => {
  try {
    return BigInt(value ?? '0x0');
  } catch {
    return 0n;
  }
};

const decimalToHex = value => {
  try {
    return `0x${BigInt(String(value)).toString(16)}`;
  } catch {
    return null;
  }
};

const balanceOfData = address => `0x70a08231000000000000000000000000${String(address).toLowerCase().replace(/^0x/, '')}`;

// Verifies symbol() and decimals() on-chain for the allowlist once per isolate.
// A mismatch is a warning, never a crash.
export async function verifyAllowlist(chainId) {
  if (allowlistVerified.has(chainId)) return;
  allowlistVerified.add(chainId);
  const tokens = VERIFIED_TOKENS.filter(token => token.chainId === Number(chainId));
  for (const token of tokens) {
    try {
      const symbol = await rpc(chainId, 'eth_call', [{ to: token.address, data: '0x95d89b41' }, 'latest']);
      const decimals = await rpc(chainId, 'eth_call', [{ to: token.address, data: '0x313ce567' }, 'latest']);
      const decoded = symbol && symbol !== '0x' ? Buffer.from(symbol.slice(2), 'hex').toString('utf8').replace(/\0/g, '').replace(/[^\x20-\x7E]/g, '').trim() : '';
      const dec = decimals && decimals !== '0x' ? Number(hexToBigInt(decimals)) : null;
      if (decoded && decoded.toUpperCase() !== token.symbol) console.warn(`Cross-chain allowlist: ${token.address} on chain ${chainId} reports symbol ${decoded}, expected ${token.symbol}`);
      if (dec != null && dec !== token.decimals) console.warn(`Cross-chain allowlist: ${token.address} on chain ${chainId} reports ${dec} decimals, expected ${token.decimals}`);
    } catch {
      // A provider outage is not a configuration error.
    }
  }
}

export async function readBalances(context, chainId, address) {
  const key = `bal:${chainId}:${address.toLowerCase()}`;
  const cached = await cacheRead(context, key);
  if (cached) return cached;
  // One retry when the balance call comes back empty: a single provider hiccup
  // must never surface as a zero balance.
  let native = null;
  let nonce = null;
  let code = null;
  for (let attempt = 0; attempt < 2 && native == null; attempt += 1) {
    [native, nonce, code] = await Promise.all([
      rpc(chainId, 'eth_getBalance', [address, 'latest']),
      rpc(chainId, 'eth_getTransactionCount', [address, 'latest']),
      rpc(chainId, 'eth_getCode', [address, 'latest']),
    ]);
  }
  // Etherscan's own balance and proxy endpoints back up a throttled RPC, so a
  // destination wallet never shows Unavailable while the indexer is reachable.
  if (native == null || nonce == null || code == null) {
    const key = secrets.get('ETHERSCAN_API_KEY');
    if (key) {
      const [balance, count, bytecode] = await Promise.all([
        native == null ? etherscanRead(chainId, 'account', 'balance', address, key) : null,
        nonce == null ? etherscanRead(chainId, 'proxy', 'eth_getTransactionCount', address, key) : null,
        code == null ? etherscanRead(chainId, 'proxy', 'eth_getCode', address, key) : null,
      ]);
      if (native == null && balance != null) native = decimalToHex(balance);
      if (nonce == null && count != null && /^0x[0-9a-fA-F]+$/.test(String(count))) nonce = String(count);
      if (code == null && bytecode != null && /^0x[0-9a-fA-F]*$/.test(String(bytecode))) code = String(bytecode);
    }
  }
  const tokens = [];
  for (const token of VERIFIED_TOKENS.filter(entry => entry.chainId === Number(chainId))) {
    const result = await rpc(chainId, 'eth_call', [{ to: token.address, data: balanceOfData(address) }, 'latest']);
    const units = hexToBigInt(result);
    if (units > 0n) tokens.push({ address: token.address, symbol: token.symbol, decimals: token.decimals, units: units.toString() });
  }
  const available = native != null;
  const payload = {
    // Null means "not read", never zero: the drawer shows Unavailable for it.
    native: available ? hexToBigInt(native).toString() : null,
    nativeDecimals: EVM_CHAINS[chainId].nativeDecimals,
    nonce: nonce != null ? Number(hexToBigInt(nonce)) : null,
    isContract: code == null ? null : code !== '0x',
    tokens,
    rpcAvailable: available,
    updatedAt: new Date().toISOString(),
  };
  // A failed read is never cached, so the next open retries instead of repeating zeros.
  if (available) await cacheWrite(context, key, 'wallet', payload, BALANCE_TTL);
  return payload;
}

// ── history ────────────────────────────────────────────────
const HISTORY_LIMIT = 200;
const HISTORY_NOTICE = 'Transaction history needs an indexer key';

// The keyed path always uses the Etherscan V2 multichain host; Routescan stays a
// keyless fallback for Ethereum.
const ETHERSCAN_V2 = 'https://api.etherscan.io/v2/api';

// account/balance and the proxy eth_* methods, used when JSON-RPC is throttled.
async function etherscanRead(chainId, module, action, address, key) {
  const url = `${ETHERSCAN_V2}?chainid=${chainId}&module=${module}&action=${action}&address=${encodeURIComponent(address)}&tag=latest&apikey=${encodeURIComponent(key)}`;
  try {
    const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(RPC_TIMEOUT) });
    const json = await response.json().catch(() => null);
    const result = json?.result;
    if (result == null || typeof result === 'object') return null;
    return String(result);
  } catch {
    return null;
  }
}

async function etherscanList(chainId, address, action, key) {
  const url = `${ETHERSCAN_V2}?chainid=${chainId}&module=account&action=${action}&address=${encodeURIComponent(address)}&sort=desc&page=1&offset=${HISTORY_LIMIT}&apikey=${encodeURIComponent(key)}`;
  try {
    const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(RPC_TIMEOUT) });
    const json = await response.json().catch(() => null);
    if (!json || String(json.status) === '0' && !Array.isArray(json.result)) return null;
    return Array.isArray(json.result) ? json.result : null;
  } catch {
    return null;
  }
}

async function routescanList(chainId, address, action) {
  const base = EVM_CHAINS[chainId]?.routescan;
  if (!base) return null;
  try {
    const response = await fetch(`${base}?chainid=${chainId}&module=account&action=${action}&address=${encodeURIComponent(address)}&sort=desc&page=1&offset=${HISTORY_LIMIT}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(RPC_TIMEOUT) });
    const json = await response.json().catch(() => null);
    return Array.isArray(json?.result) ? json.result : null;
  } catch {
    return null;
  }
}

async function blockscoutList(chainId, address) {
  const base = EVM_CHAINS[chainId]?.blockscout;
  if (!base) return null;
  try {
    const response = await fetch(`${base}/api/v2/addresses/${encodeURIComponent(address)}/transactions`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(RPC_TIMEOUT) });
    if (!response.ok) return null;
    const json = await response.json();
    const items = Array.isArray(json.items) ? json.items : null;
    if (!items) return null;
    return items.map(item => ({
      hash: item.hash,
      timeStamp: String(Math.floor(Date.parse(item.timestamp) / 1000)),
      from: item.from?.hash ?? '',
      to: item.to?.hash ?? '',
      value: item.value ?? '0',
      input: item.raw_input ?? '0x',
      isError: item.status === 'error' ? '1' : '0',
    }));
  } catch {
    return null;
  }
}

const normalizeTx = item => ({
  hash: item.hash,
  time: Number(item.timeStamp ?? 0),
  from: String(item.from ?? '').toLowerCase(),
  to: String(item.to ?? '').toLowerCase(),
  value: String(item.value ?? '0'),
  input: item.input ?? '0x',
  success: String(item.isError ?? '0') !== '1',
});

const normalizeInternal = item => ({
  hash: item.hash,
  time: Number(item.timeStamp ?? 0),
  from: String(item.from ?? '').toLowerCase(),
  to: String(item.to ?? '').toLowerCase(),
  value: String(item.value ?? '0'),
  success: String(item.isError ?? '0') !== '1',
});

const normalizeToken = (item, address) => ({
  hash: item.hash,
  time: Number(item.timeStamp ?? 0),
  from: String(item.from ?? '').toLowerCase(),
  to: String(item.to ?? '').toLowerCase(),
  contract: String(item.contractAddress ?? '').toLowerCase(),
  amount: String(item.value ?? '0'),
  symbol: item.tokenSymbol ?? '',
  name: item.tokenName ?? '',
  decimals: Number(item.tokenDecimal ?? 18),
  signedByTraced: String(item.from ?? '').toLowerCase() === address.toLowerCase(),
});

export async function readHistory(context, chainId, address, since = 0) {
  const key = `tx:${chainId}:${address.toLowerCase()}`;
  const cached = await cacheRead(context, key);
  if (cached) return cached;

  const apiKey = secrets.get('ETHERSCAN_API_KEY');
  let transactions = null;
  let internal = null;
  let tokenTransfers = null;

  if (apiKey) {
    [transactions, internal, tokenTransfers] = await Promise.all([
      etherscanList(chainId, address, 'txlist', apiKey),
      etherscanList(chainId, address, 'txlistinternal', apiKey),
      etherscanList(chainId, address, 'tokentx', apiKey),
    ]);
  }
  // Ethereum keeps working without a key through Blockscout, then Routescan.
  if (!transactions && chainId === 1) transactions = await blockscoutList(chainId, address);
  if (!transactions) transactions = await routescanList(chainId, address, 'txlist');

  const alchemy = secrets.get('ALCHEMY_API_KEY');
  if (!transactions && alchemy && (chainId === 8453 || chainId === 42161)) {
    transactions = await alchemyTransfers(chainId, address, alchemy);
  }

  const payload = {
    available: Array.isArray(transactions),
    notice: Array.isArray(transactions) ? '' : HISTORY_NOTICE,
    transactions: (transactions ?? []).slice(0, HISTORY_LIMIT).map(normalizeTx),
    internal: (internal ?? []).slice(0, HISTORY_LIMIT).map(normalizeInternal),
    tokenTransfers: (tokenTransfers ?? []).slice(0, HISTORY_LIMIT).map(item => normalizeToken(item, address)),
    fetchedAt: new Date().toISOString(),
  };
  const newest = payload.transactions.reduce((max, tx) => Math.max(max, tx.time), 0);
  const old = newest > 0 && Date.now() / 1000 - newest > 7 * 86400;
  payload.complete = payload.transactions.length < HISTORY_LIMIT
    || (since > 0 && payload.transactions.some(tx => tx.time <= since));
  await cacheWrite(context, key, 'history', payload, old ? HISTORY_LONG_TTL : HISTORY_TTL);
  return payload;
}

// Optional Alchemy transfer list for Base and Arbitrum.
async function alchemyTransfers(chainId, address, key) {
  const host = chainId === 8453 ? 'base-mainnet' : 'arb-mainnet';
  try {
    const response = await fetch(`https://${host}.g.alchemy.com/v2/${key}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'alchemy_getAssetTransfers',
        params: [{ fromAddress: address, toAddress: address, category: ['external', 'internal', 'erc20'], maxCount: '0x64', withMetadata: true, excludeZeroValue: false }],
      }),
      signal: AbortSignal.timeout(RPC_TIMEOUT),
    });
    const json = await response.json();
    const list = json?.result?.transfers;
    if (!Array.isArray(list)) return null;
    return list.map(item => ({
      hash: item.hash,
      timeStamp: String(Math.floor(Date.parse(item.metadata?.blockTimestamp ?? Date.now()) / 1000)),
      from: item.from ?? '',
      to: item.to ?? '',
      value: item.rawContract?.value ?? '0',
      input: '0x',
      isError: '0',
    }));
  } catch {
    return null;
  }
}

export { allowlistedAddresses, verifiedToken };