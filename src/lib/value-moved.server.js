// Value Moved pricing engine. Runs only on the server: the CoinGecko demo key
// is read from the secret COINGECKO_API_KEY and never leaves this module.
//
// Only public mint addresses and time ranges are sent to CoinGecko. Wallet
// addresses, notes, labels and case data never leave the app.
import { secrets } from 'base44:runtime';
import { valueMoved } from '@/lib/value-moved-config';
import { poisoning } from '@/lib/trace-insights';
import { decodeInvestigationPages } from '@/lib/investigation-journal';
import { labelIndex } from '@/lib/entity-labels';
import { bridges } from '@/lib/bridges';
import { tokenSymbol } from '@/lib/trace-model';
import { coinbaseSolPoints } from '@/lib/sol-history.server';
import { buildValueAnalytics, prepareRows, totalsOf, traceToFinal, transferKey, usdOf, exitFinder } from '@/lib/value-moved-analytics';
import { summarizeCounterparties } from '@/lib/counterparty-scope';
import { buildMoneyFlow } from '@/lib/money-flow';

const SOL = 'SOL';
const WRAPPED_SOL = 'So11111111111111111111111111111111111111112';
const SOL_MINTS = new Set([SOL, WRAPPED_SOL]);
const HOUR = valueMoved.bucketSeconds;
const DAY = 86400;
const NO_DATA = 'no price data from CoinGecko for this token at that time';
const OLD_NOTE = 'older than Demo history';
const BUDGET_MESSAGE = 'Price data limit reached for this month; cached prices are still shown.';
const UNPRICED_TTL = 6 * 3600000;
// Per invocation: stop starting new mints once this much runtime is used, and
// never more than this many mints, so the call always answers well in time.
const RUNTIME_BUDGET_MS = 40000;
const MAX_MINTS_PER_CALL = 30;
const MAX_THROTTLE_WAIT_MS = 20000;

class RateLimitError extends Error {
  constructor(message, waitSeconds) {
    super(message);
    this.waitSeconds = waitSeconds;
  }
}
class NoPriceData extends Error {}

const nowIso = () => new Date().toISOString();
const shortMint = mint => (String(mint ?? '').length > 8 ? `${String(mint).slice(0, 4)}…${String(mint).slice(-4)}` : String(mint ?? ''));
// Wrapped SOL and native SOL are the same asset to a reader of the trace.
const withSolSymbol = row => (SOL_MINTS.has(row.mint) && row.symbol !== 'SOL' ? { ...row, symbol: 'SOL' } : row);
const bucket = seconds => Math.floor(seconds / HOUR) * HOUR;
const round = (value, digits) => {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function humanAmount(units, decimals) {
  const digits = Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : 0;
  const text = BigInt(units).toString().padStart(digits + 1, '0');
  const whole = digits ? text.slice(0, -digits) : text;
  const fraction = digits ? text.slice(-digits) : '';
  const value = Number(`${whole}.${fraction || '0'}`);
  return Number.isFinite(value) ? value : 0;
}

const gapText = seconds => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

// ── shared throttle: maxCallsPerMinute across every run in this worker ──
const callLog = [];
async function throttle() {
  for (;;) {
    const now = Date.now();
    while (callLog.length && now - callLog[0] > 60000) callLog.shift();
    if (callLog.length < valueMoved.maxCallsPerMinute) {
      callLog.push(now);
      return;
    }
    const wait = 60000 - (now - callLog[0]) + 60;
    // A long wait is handed back to the client as a pause instead of stalling
    // the request past its budget.
    if (wait > MAX_THROTTLE_WAIT_MS) throw new RateLimitError('throttled', Math.ceil(wait / 1000));
    await new Promise(resolve => setTimeout(resolve, wait));
  }
}

const monthKey = () => new Date().toISOString().slice(0, 7);

async function readApiCalls(entities) {
  const page = await entities.ApiUsage.filter({ month: monthKey() }, { limit: 1 });
  return page.items?.[0]?.calls ?? 0;
}

// Every CoinGecko request counts, including errors.
async function countApiCall(entities) {
  const month = monthKey();
  const page = await entities.ApiUsage.filter({ month }, { limit: 1 });
  const row = page.items?.[0];
  if (row) await entities.ApiUsage.update(row.id, { calls: (row.calls ?? 0) + 1 });
  else await entities.ApiUsage.create({ month, calls: 1 });
}

async function cgGet(entities, path, params) {
  const key = secrets.get('COINGECKO_API_KEY');
  if (!key) throw new NoPriceData('price source unavailable');
  await throttle();
  await countApiCall(entities);
  const url = new URL(valueMoved.baseUrl + path);
  for (const [name, value] of Object.entries(params ?? {})) if (value != null) url.searchParams.set(name, String(value));
  const response = await fetch(url.toString(), {
    headers: { accept: 'application/json', 'x-cg-demo-api-key': key },
  });
  if (response.status === 429) {
    // The batch stops here and the client waits this long before calling again,
    // so a throttled mint is retried in the next batch instead of failing.
    const header = Number(response.headers.get('retry-after'));
    const wait = Number.isFinite(header) && header > 0 ? Math.min(header, 120) : valueMoved.rateLimitWaitSeconds;
    throw new RateLimitError('rate limited', wait);
  }
  if (response.status === 404 || response.status === 400 || response.status === 422) throw new NoPriceData(NO_DATA);
  if (response.status === 401 || response.status === 403) throw new NoPriceData('price source unavailable');
  if (!response.ok) throw new NoPriceData('price source unavailable');
  return response.json();
}

// ── token metadata ─────────────────────────────────────────
// Symbol and name for a mint: CoinGecko onchain token info first, then the
// on-chain metadata behind the mint (Helius asset), then a short mint. Cached in
// TokenMeta so a mint is looked up once.
async function heliusRpc(method, params) {
  const key = secrets.get('HELIUS_API_KEY');
  if (!key) return null;
  try {
    const response = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'token-meta', method, params }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

// Symbol and name read from the token's Metaplex metadata account: the asset
// record first, then the DAS token metadata method for a bare mint.
async function metaplexTokenMeta(mint) {
  const asset = await heliusRpc('getAsset', { id: mint });
  const meta = asset?.result?.content?.metadata;
  const symbol = String(meta?.symbol ?? '').trim();
  if (symbol) return { symbol: symbol.toUpperCase().slice(0, 24), name: String(meta?.name ?? '').trim().slice(0, 64), source: 'onchain' };
  const list = await heliusRpc('getTokenMetadata', [mint]);
  const first = Array.isArray(list?.result) ? list.result[0] : null;
  const second = String(first?.symbol ?? '').trim();
  if (second) return { symbol: second.toUpperCase().slice(0, 24), name: String(first?.name ?? '').trim().slice(0, 64), source: 'onchain' };
  return null;
}

async function resolveTokenMeta(entities, mint) {
  const clean = String(mint ?? '');
  if (SOL_MINTS.has(clean)) return { symbol: 'SOL', name: 'Solana' };
  const cached = await entities.TokenMeta.filter({ mint: clean }, { limit: 1 });
  const hit = cached.items?.[0];
  // A mint cached as its own short address is looked up again after a while:
  // metadata is often published after a token first trades.
  const fallbackFresh = hit?.source === 'mint' && hit.resolved_at
    && Date.now() - Date.parse(hit.resolved_at) < 6 * 3600000;
  if (hit?.symbol && (hit.source !== 'mint' || fallbackFresh)) return { symbol: hit.symbol, name: hit.name ?? '' };
  let meta = null;
  try {
    const data = await cgGet(entities, `/onchain/networks/solana/tokens/${encodeURIComponent(clean)}`, {});
    const attrs = data?.data?.attributes;
    if (attrs?.symbol) {
      meta = { symbol: String(attrs.symbol).toUpperCase().slice(0, 24), name: String(attrs.name ?? '').slice(0, 64), source: 'coingecko' };
    }
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
  }
  if (!meta) meta = await metaplexTokenMeta(clean);
  if (!meta) {
    if (hit?.symbol) {
      // Still unnamed: keep the fallback and restart the retry window so the
      // lookups are not repeated on every read.
      await entities.TokenMeta.update(hit.id, { resolved_at: nowIso() });
      return { symbol: hit.symbol, name: hit.name ?? '' };
    }
    meta = { symbol: shortMint(clean), name: '', source: 'mint' };
  }
  const patch = { symbol: meta.symbol, name: meta.name, source: meta.source, resolved_at: nowIso() };
  if (hit) await entities.TokenMeta.update(hit.id, patch);
  else await entities.TokenMeta.create({ mint: clean, ...patch });
  return meta;
}

// Symbols for the few mints a handoff brief names, so the token contract line
// reads "$TRACE" instead of a truncated address. Cached in TokenMeta like every
// other lookup.
export async function resolveMintSymbols(base44, mints) {
  const entities = base44.asServiceRole.entities;
  const out = {};
  for (const mint of mints) {
    try {
      const meta = await resolveTokenMeta(entities, mint);
      const symbol = String(meta?.symbol ?? '');
      if (!symbol || /^[A-Za-z0-9]{4}…[A-Za-z0-9]{4}$/.test(symbol)) continue;
      out[mint] = { symbol, name: meta.name || '' };
    } catch { /* an unnamed mint is left out, never guessed */ }
  }
  return out;
}

// Rows priced before their token had a name carry the short mint as the symbol.
// Their metadata is resolved here (and cached) so the donut, the table, the
// filters, the graph edges and the CSV all read the same symbol and name.
const SHORT_MINT = /^[A-Za-z0-9]{4}…[A-Za-z0-9]{4}$/;
const unnamed = row => !row.symbol || SHORT_MINT.test(String(row.symbol)) || !row.token_name;

async function hydrateTokenMeta(entities, rows) {
  const mints = new Set();
  for (const row of rows) if (row.mint && unnamed(row)) mints.add(row.mint);
  if (!mints.size) return rows;
  const metas = new Map();
  for (const mint of [...mints].slice(0, 8)) {
    try { metas.set(mint, await resolveTokenMeta(entities, mint)); } catch { /* keep what the row has */ }
  }
  if (!metas.size) return rows;
  return rows.map(row => {
    const meta = metas.get(row.mint);
    if (!meta?.symbol) return row;
    return { ...row, symbol: meta.symbol, token_name: meta.name || row.token_name };
  });
}

// ── price cache ────────────────────────────────────────────
async function readCacheRows(entities, mint, from, to) {
  const map = new Map();
  let cursor;
  do {
    const page = await entities.PriceCache.filter({ mint, bucketStart: { $gte: from, $lte: to } }, { limit: 500, cursor });
    for (const row of page.items ?? []) if (!map.has(row.bucketStart)) map.set(row.bucketStart, row);
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return map;
}

async function writeCacheRows(entities, rows) {
  for (let i = 0; i < rows.length; i += 100) await entities.PriceCache.bulkCreate(rows.slice(i, i + 100));
}

const cacheRow = (mint, seconds, priceUsd, source, confidence, pointTime, extra = {}) => ({
  mint,
  bucketStart: bucket(seconds),
  priceUsd,
  source,
  confidence,
  pointTime,
  createdAt: nowIso(),
  ...extra,
});

const unpricedCache = (mint, seconds, note) => ({
  mint,
  bucketStart: bucket(seconds),
  priceUsd: 0,
  source: 'coin_history',
  confidence: 'unpriced',
  pointTime: 0,
  note,
  expires_at: new Date(Date.now() + UNPRICED_TTL).toISOString(),
  createdAt: nowIso(),
});

// ── matching ───────────────────────────────────────────────
const normalizePoints = prices => (Array.isArray(prices) ? prices : [])
  .filter(point => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]) && point[1] > 0)
  .map(point => ({ t: Math.round(point[0] / 1000), p: point[1] }))
  .sort((a, b) => a.t - b.t);

function nearestPoint(points, time) {
  if (!points.length) return null;
  let best = points[0];
  for (const point of points) if (Math.abs(point.t - time) < Math.abs(best.t - time)) best = point;
  return best;
}

function medianGap(points) {
  if (points.length < 2) return 0;
  const gaps = [];
  for (let i = 1; i < points.length; i += 1) gaps.push(points[i].t - points[i - 1].t);
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

const sameUtcDay = (a, b) => new Date(a * 1000).toISOString().slice(0, 10) === new Date(b * 1000).toISOString().slice(0, 10);

const priced = (item, point, source, confidence, note) => ({
  item,
  priceUsd: round(point.p, 12),
  valueUsd: round(item.amount * point.p, 6),
  source,
  confidence,
  note,
  pointTime: point.t,
});

const unpriced = (item, note) => ({ item, priceUsd: 0, valueUsd: 0, source: 'coin_history', confidence: 'unpriced', note, pointTime: 0 });

// ── pool candle fallback ───────────────────────────────────
async function priceFromPools(entities, mint, items, writes) {
  if (mint === SOL) return { results: items.map(item => unpriced(item, NO_DATA)), writes };
  let poolAddress = '';
  try {
    const data = await cgGet(entities, `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`, { page: 1 });
    const first = data?.data?.[0];
    poolAddress = first?.attributes?.address ?? String(first?.id ?? '').split('_').pop() ?? '';
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
    poolAddress = '';
  }
  if (!poolAddress) return { results: items.map(item => unpriced(item, NO_DATA)), writes };

  const times = items.map(item => item.blockTime);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const span = Math.min(1000, Math.ceil((last - first) / HOUR) + 3);
  let candles = [];
  try {
    const data = await cgGet(entities, `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour`, {
      aggregate: 1,
      before_timestamp: last + HOUR,
      limit: span,
      include_empty_intervals: false,
    });
    const list = data?.data?.attributes?.ohlcv_list;
    candles = (Array.isArray(list) ? list : [])
      .filter(candle => Array.isArray(candle) && Number.isFinite(candle[0]) && Number.isFinite(candle[4]) && candle[4] > 0)
      .map(candle => ({ t: Math.round(candle[0]), p: candle[4] }))
      .sort((a, b) => a.t - b.t);
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
    candles = [];
  }
  if (!candles.length) return { results: items.map(item => unpriced(item, NO_DATA)), writes };

  const byHour = new Map(candles.map(candle => [bucket(candle.t), candle]));
  for (const candle of candles) writes.push(cacheRow(mint, candle.t, candle.p, 'pool_ohlcv', 'exact', candle.t));
  const results = items.map(item => {
    const inside = byHour.get(bucket(item.blockTime));
    if (inside) return priced(item, inside, 'pool_ohlcv', 'exact', '');
    const near = nearestPoint(candles, item.blockTime);
    if (near && Math.abs(near.t - item.blockTime) <= 6 * HOUR) {
      return priced(item, near, 'pool_ohlcv', 'nearest', `nearest candle ${gapText(Math.abs(near.t - item.blockTime))} away`);
    }
    return unpriced(item, NO_DATA);
  });
  return { results, writes };
}

// Nearest returned point wins: within the hour (or the same UTC day for daily
// data) it is exact, otherwise it is a stated gap up to a week.
function matchPoints(items, points, source) {
  const daily = medianGap(points) > 72000;
  const results = [];
  const remaining = [];
  for (const item of items) {
    const near = nearestPoint(points, item.blockTime);
    if (!near) { remaining.push(item); continue; }
    const gap = Math.abs(near.t - item.blockTime);
    if (gap <= HOUR) { results.push(priced(item, near, source, 'exact', '')); continue; }
    if (daily && sameUtcDay(near.t, item.blockTime)) { results.push(priced(item, near, source, 'exact', '')); continue; }
    if (gap <= 7 * DAY) { results.push(priced(item, near, source, 'nearest', `nearest point ${gapText(gap)} away`)); continue; }
    remaining.push(item);
  }
  return { results, remaining };
}

// ── one mint: cached points first, then one ranged history call ──
async function priceFresh(entities, mint, items, writes) {
  const times = items.map(item => item.blockTime);
  const from = Math.floor(Math.min(...times) - HOUR);
  const to = Math.ceil(Math.max(...times) + HOUR);
  let points = [];
  try {
    const data = SOL_MINTS.has(mint)
      ? await cgGet(entities, '/coins/solana/market_chart/range', { vs_currency: 'usd', from, to })
      : await cgGet(entities, `/coins/solana/contract/${encodeURIComponent(mint)}/market_chart/range`, { vs_currency: 'usd', from, to });
    points = normalizePoints(data?.prices);
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
    points = [];
  }

  if (!points.length) return priceFromPools(entities, mint, items, writes);

  for (const point of points) writes.push(cacheRow(mint, point.t, point.p, 'coin_history', 'exact', point.t));
  const { results, remaining } = matchPoints(items, points, 'coin_history');
  if (remaining.length) {
    const fallback = await priceFromPools(entities, mint, remaining, writes);
    results.push(...fallback.results);
  }
  return { results, writes };
}

// Older than the CoinGecko window: SOL is priced from Coinbase's full history,
// which is what the value of an older trace is usually carried by.
async function priceOldSol(mint, items, writes) {
  const times = items.map(item => item.blockTime);
  const from = Math.floor(Math.min(...times) - HOUR);
  const to = Math.ceil(Math.max(...times) + HOUR);
  let points = [];
  try {
    points = await coinbaseSolPoints(from, to);
  } catch {
    points = [];
  }
  if (!points.length) return items.map(item => unpriced(item, OLD_NOTE));
  for (const point of points) writes.push(cacheRow(mint, point.t, point.p, 'coinbase_history', 'exact', point.t));
  const { results, remaining } = matchPoints(items, points, 'coinbase_history');
  return [...results, ...remaining.map(item => unpriced(item, OLD_NOTE))];
}

async function priceMint(entities, mint, items) {
  const results = [];
  const writes = [];
  const from = bucket(Math.min(...items.map(item => item.blockTime)));
  const to = bucket(Math.max(...items.map(item => item.blockTime)));
  const cache = await readCacheRows(entities, mint, from, to);
  const misses = [];
  for (const item of items) {
    const row = cache.get(bucket(item.blockTime));
    if (row && row.confidence !== 'unpriced') {
      results.push({ item, priceUsd: row.priceUsd ?? 0, valueUsd: round(item.amount * (row.priceUsd ?? 0), 6), source: row.source ?? 'coin_history', confidence: row.confidence, note: row.note ?? '', pointTime: row.pointTime ?? 0 });
      continue;
    }
    // A verdict from before SOL had a full-history source is re-checked.
    if (row && row.confidence === 'unpriced' && row.note !== OLD_NOTE && row.expires_at && Date.parse(row.expires_at) > Date.now()) {
      results.push(unpriced(item, row.note || NO_DATA));
      continue;
    }
    misses.push(item);
  }
  if (!misses.length) return results;

  const cutoff = Math.floor(Date.now() / 1000) - valueMoved.maxHistoryDays * DAY;
  const old = misses.filter(item => item.blockTime < cutoff);
  const fresh = misses.filter(item => item.blockTime >= cutoff);
  if (old.length) {
    if (SOL_MINTS.has(mint)) results.push(...await priceOldSol(mint, old, writes));
    else for (const item of old) results.push(unpriced(item, OLD_NOTE));
  }
  if (fresh.length) {
    const outcome = await priceFresh(entities, mint, fresh, writes);
    results.push(...outcome.results);
    writes.push(...outcome.writes);
  }

  const known = new Set(cache.keys());
  const freshWrites = [];
  for (const row of writes) {
    if (known.has(row.bucketStart)) continue;
    known.add(row.bucketStart);
    freshWrites.push(row);
  }
  // Unpriced buckets are cached for six hours so a failure is not retried in a
  // loop; a matched point is also cached under the transfer's own hour, so a
  // re-price answers from the cache instead of calling out again.
  for (const row of results) {
    const start = bucket(row.item.blockTime);
    if (known.has(start)) continue;
    known.add(start);
    freshWrites.push(row.confidence === 'unpriced'
      ? unpricedCache(mint, row.item.blockTime, row.note)
      : cacheRow(mint, row.item.blockTime, row.priceUsd, row.source, row.confidence, row.pointTime, { note: row.note }));
  }
  if (freshWrites.length) await writeCacheRows(entities, freshWrites);
  return results;
}

// ── investigation transfers ────────────────────────────────
async function readInvestigationPages(entities, investigationId) {
  const parts = [];
  let cursor;
  do {
    const page = await entities.InvestigationPage.filter({ investigation_id: investigationId }, { sort: 'page_index', limit: 10, cursor });
    parts.push(...(page.items ?? []));
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return decodeInvestigationPages(parts);
}

async function collectItems(entities, investigation) {
  const pages = await readInvestigationPages(entities, investigation.id);
  const rows = pages.flatMap(page => page.rows ?? []).filter(row => row && row.sig && Array.isArray(row.transfers));
  const { hidden } = poisoning({ root: investigation.wallet, rows });
  const items = new Map();
  for (const row of rows) {
    if (row.failed || !row.time || hidden.has(row.sig)) continue;
    const transfers = Array.isArray(row.transfers) ? row.transfers : [];
    transfers.forEach((flow, index) => {
      if (!flow || flow.a === flow.b) return;
      let units;
      try { units = BigInt(flow.units); } catch { return; }
      if (units <= 0n) return;
      const amount = humanAmount(units, flow.decimals);
      if (!(amount > 0)) return;
      const key = `${row.sig}:${index}`;
      if (items.has(key)) return;
      const mint = flow.token === SOL ? SOL : String(flow.token ?? '');
      if (!mint) return;
      items.set(key, {
        key,
        signature: row.sig,
        hopIndex: index,
        blockTime: row.time,
        mint,
        symbol: SOL_MINTS.has(mint) ? 'SOL' : tokenSymbol(mint),
        amount,
        from: flow.a,
        to: flow.b,
      });
    });
  }
  return [...items.values()].slice(0, valueMoved.maxTransfersPerRun);
}

async function readAllPriced(entities, investigationId, ownerId) {
  const rows = [];
  let cursor;
  do {
    const page = await entities.PricedTransfer.filter({ investigation_id: investigationId, owner_id: ownerId }, { limit: 500, cursor });
    rows.push(...(page.items ?? []));
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return rows;
}

async function labelLookup(entities) {
  const [publicLabels, privateLabels] = await Promise.all([
    entities.EntityLabel.filter({ chain: 'solana' }, { limit: 500 }),
    entities.PrivateLabel.filter({ chain: 'solana' }, { limit: 500 }),
  ]);
  return labelIndex(publicLabels.items ?? [], privateLabels.items ?? []);
}

const bridgeAddresses = new Set(bridges.flatMap(bridge => bridge.programs ?? []));
const bridgeNameByProgram = new Map(bridges.flatMap(bridge => (bridge.programs ?? []).map(program => [program, bridge.name])));

// A leg that lands at a bridge or a labeled exchange is an exit, never churn.
const exitPredicate = labels => exitFinder(
  address => labels.get(address) ?? null,
  address => bridgeNameByProgram.get(address) ?? null,
);

async function summarize(entities, investigation, rows) {
  const wallet = investigation.wallet;
  const labels = await labelLookup(entities);
  const perWallet = new Map();
  let totalUsd = 0;
  let pricedCount = 0;
  let unpricedCount = 0;
  let toExchangesUsd = 0;
  let toBridgesUsd = 0;
  for (const row of rows) {
    if (row.confidence === 'unpriced') { unpricedCount += 1; continue; }
    const value = Number(row.value_usd) || 0;
    totalUsd += value;
    pricedCount += 1;
    const peer = row.from_address === wallet ? row.to_address : row.from_address;
    if (!peer) continue;
    const entry = perWallet.get(peer) ?? { address: peer, usd: 0, count: 0, cluster: labels.get(peer)?.entity ?? '' };
    entry.usd += value;
    entry.count += 1;
    perWallet.set(peer, entry);
    const outgoing = row.from_address === wallet;
    const label = labels.get(peer);
    if (outgoing && (label?.category === 'cex_hot' || label?.category === 'cex_deposit')) toExchangesUsd += value;
    if (outgoing && (label?.category === 'bridge' || bridgeAddresses.has(peer))) toBridgesUsd += value;
  }
  return {
    totalUsd: round(totalUsd, 2),
    pricedCount,
    unpricedCount,
    perWallet: [...perWallet.values()].sort((a, b) => b.usd - a.usd).slice(0, 8).map(entry => ({ ...entry, usd: round(entry.usd, 2) })),
    toExchangesUsd: round(toExchangesUsd, 2),
    toBridgesUsd: round(toBridgesUsd, 2),
    // Which trace the figures were computed from, so a longer trace can offer
    // a re-price instead of silently showing older numbers.
    tracePages: investigation.pages_done ?? 0,
    pricedAt: nowIso(),
  };
}

const toRecord = (item, row, investigationId, ownerId, runId, meta) => ({
  investigation_id: investigationId,
  owner_id: ownerId,
  run_id: runId,
  signature: item.signature,
  hop_index: item.hopIndex,
  block_time: item.blockTime,
  mint: item.mint,
  symbol: meta?.symbol || item.symbol || '',
  token_name: meta?.name ?? '',
  amount: item.amount,
  price_usd: row.priceUsd ?? 0,
  value_usd: row.valueUsd ?? 0,
  point_time: row.pointTime ?? 0,
  source: row.source ?? 'coin_history',
  confidence: row.confidence,
  note: (row.note ?? '').slice(0, 160),
  from_address: item.from,
  to_address: item.to,
});

// One invocation prices whole mints until its runtime budget runs out, then
// answers. The client calls again with the returned runId, so a long
// investigation finishes from a single click.
export async function runPricing(base44, { investigationId, ownerId, runId }) {
  const startedAt = Date.now();
  const outOfTime = () => Date.now() - startedAt > RUNTIME_BUDGET_MS;
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation) return { error: 'not_found' };

  const id = runId ?? crypto.randomUUID();
  if (!runId) await entities.PricedTransfer.deleteMany({ investigation_id: investigationId, owner_id: ownerId });

  // One pass over this run's rows gives both the continuation set and the totals.
  const stored = new Set();
  let pricedCount = 0;
  let unpricedCount = 0;
  let totalUsd = 0;
  let cursor;
  do {
    const page = await entities.PricedTransfer.filter({ investigation_id: investigationId, owner_id: ownerId, run_id: id }, { limit: 500, cursor });
    for (const row of page.items ?? []) {
      stored.add(`${row.signature}:${row.hop_index}`);
      if (row.confidence === 'unpriced') unpricedCount += 1;
      else {
        pricedCount += 1;
        totalUsd += Number(row.value_usd) || 0;
      }
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);

  const items = await collectItems(entities, investigation);
  const budgetExhausted = (await readApiCalls(entities)) >= valueMoved.monthlyCallBudget;

  // Every pending transfer of a mint is priced from one ranged history call.
  const groups = new Map();
  for (const item of items) {
    if (stored.has(item.key)) continue;
    const list = groups.get(item.mint);
    if (list) list.push(item);
    else groups.set(item.mint, [item]);
  }

  let retryAfter = 0;
  let rateLimited = false;
  let mintsDone = 0;
  if (!budgetExhausted) {
    for (const [mint, list] of groups) {
      if (mintsDone >= MAX_MINTS_PER_CALL || outOfTime()) break;
      try {
        const meta = await resolveTokenMeta(entities, mint);
        const results = await priceMint(entities, mint, list);
        const records = results.map(result => toRecord(result.item, result, investigationId, ownerId, id, meta));
        for (let i = 0; i < records.length; i += 100) await entities.PricedTransfer.bulkCreate(records.slice(i, i + 100));
        for (const record of records) {
          stored.add(`${record.signature}:${record.hop_index}`);
          if (record.confidence === 'unpriced') unpricedCount += 1;
          else {
            pricedCount += 1;
            totalUsd += Number(record.value_usd) || 0;
          }
        }
        mintsDone += 1;
      } catch (error) {
        if (!(error instanceof RateLimitError)) throw error;
        // Rate limited: nothing for this mint was written, so the next batch
        // picks it up again after the client waits.
        rateLimited = true;
        retryAfter = error.waitSeconds ?? valueMoved.rateLimitWaitSeconds;
        break;
      }
    }
  }

  const remaining = items.length - stored.size;
  if (remaining <= 0) {
    const rows = await readAllPriced(entities, investigationId, ownerId);
    const summary = await summarize(entities, investigation, rows);
    await entities.Investigation.update(investigationId, { valueMovedSummary: summary });
    return {
      runId: id,
      done: true,
      priced: summary.pricedCount,
      unpriced: summary.unpricedCount,
      remaining: 0,
      totalUsd: summary.totalUsd,
      total: rows.length,
    };
  }

  return {
    runId: id,
    done: false,
    priced: pricedCount,
    unpriced: unpricedCount,
    remaining,
    totalUsd: round(totalUsd, 2),
    total: items.length,
    retryAfter,
    paused: budgetExhausted,
    message: budgetExhausted
      ? BUDGET_MESSAGE
      : rateLimited ? `CoinGecko rate limit reached; resuming in ${retryAfter}s.` : '',
  };
}

export async function readValueMoved(base44, investigationId, ownerId) {
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation) return { summary: null, chips: {}, edgeTotals: {}, counts: null, tokens: {}, counterparties: [], counterpartyScope: null };
  const summary = investigation.valueMovedSummary ?? null;
  if (!summary) return { summary: null, chips: {}, edgeTotals: {}, counts: null, stale: false, tokens: {}, counterparties: [], counterpartyScope: null };
  // The trace grew past what the figures cover (a resumed run), and the owner
  // has not yet accepted the older pricing.
  const covered = summary.ackPages ?? summary.tracePages;
  const stale = Number.isFinite(covered) ? (investigation.pages_done ?? 0) > covered : false;

  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const wallet = investigation.wallet;
  const chips = {};
  const edges = {};
  const sources = new Set();
  let pricedCount = 0;
  let unpricedCount = 0;
  for (const row of rows) {
    const unpricedRow = row.confidence === 'unpriced';
    if (!unpricedRow) sources.add(row.source ?? 'coin_history');
    chips[`${row.signature}|${row.from_address}|${row.to_address}`] = {
      v: unpricedRow ? null : Number(row.value_usd) || 0,
      c: row.confidence,
      p: unpricedRow ? null : Number(row.price_usd) || 0,
      s: row.source ?? '',
      t: row.point_time ?? 0,
      n: row.note ?? '',
    };
    const peer = row.from_address === wallet ? row.to_address : row.from_address;
    if (peer) {
      const direction = row.from_address === wallet ? 'out' : 'in';
      const key = `${direction}:${peer}`;
      const edge = edges[key] ?? { usd: 0, priced: false, nearest: false };
      if (unpricedRow) {
        edges[key] = edge;
      } else {
        edge.usd += Number(row.value_usd) || 0;
        edge.priced = true;
        if (row.confidence === 'nearest') edge.nearest = true;
        edges[key] = edge;
      }
    }
    if (unpricedRow) unpricedCount += 1; else pricedCount += 1;
  }
  const edgeTotals = {};
  for (const [key, edge] of Object.entries(edges)) {
    edgeTotals[key] = {
      usd: edge.priced ? round(edge.usd, 2) : null,
      confidence: !edge.priced ? 'unpriced' : edge.nearest ? 'nearest' : 'exact',
    };
  }
  // Deduped, round-trip-aware figures for the headline and the new visuals.
  // The stored summary keeps its own (gross) meaning for older traces.
  const labels = await labelLookup(entities);
  const analyticsOf = includeChurn => buildValueAnalytics({
    rows: rows.map(withSolSymbol),
    wallet,
    labelFor: address => labels.get(address) ?? null,
    bridgeNameFor: address => bridgeNameByProgram.get(address) ?? null,
    includeChurn,
  });
  const analytics = analyticsOf(false);
  // Per-counterparty historical totals over the same deduped, churn-free legs the
  // analytics use, so a counterparty share in the Overview and a total in the KPI
  // strip are the same population on the same basis. Local computation only: no
  // price request is made here.
  const prepared = prepareRows(
    rows.map(withSolSymbol),
    wallet,
    exitFinder(address => labels.get(address) ?? null, address => bridgeNameByProgram.get(address) ?? null),
  );
  const counterparties = summarizeCounterparties(prepared.rows, wallet, { churn: prepared.churn });
  // The same flow with the churn legs put back, so the reader can see what the
  // flash loans added. The exit figures stay churn-free in both.
  const analyticsChurn = analytics.churn?.legs > 0 ? analyticsOf(true) : null;
  const tokens = {};
  for (const row of rows) {
    if (!row.mint || tokens[row.mint] || !row.symbol) continue;
    tokens[row.mint] = { symbol: row.symbol, name: row.token_name || '' };
  }
  return {
    summary,
    chips,
    edgeTotals,
    stale,
    analytics,
    analyticsChurn,
    // Additive: the per-address historical totals the Overview shares come from,
    // and the population they cover. Existing consumers are untouched.
    counterparties: [...counterparties.byAddress.values()],
    counterpartyScope: counterparties.scope,
    wallet,
    tokens,
    sources: [...sources],
    counts: { total: rows.length, priced: pricedCount, unpriced: unpricedCount },
  };
}

// Keep the figures as they are for the current trace: the offer to re-price is
// not shown again until the trace grows further.
export async function keepValueMoved(base44, investigationId, ownerId) {
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation?.valueMovedSummary) return { ok: false };
  const summary = { ...investigation.valueMovedSummary, ackPages: investigation.pages_done ?? 0 };
  await entities.Investigation.update(investigationId, { valueMovedSummary: summary });
  return { ok: true };
}

// The table filters (direction, churn, destination group) are derived from the
// subject wallet, so the page is built from the deduped set in memory.
export async function readPricedPage(base44, {
  investigationId, ownerId, cursor, confidence, sort, token, minUsd, direction, hideChurn, addresses,
}) {
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation) return { items: [], next_cursor: null, has_more: false, tokens: [], total: 0 };
  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const prepared = prepareRows(rows, investigation.wallet, exitPredicate(await labelLookup(entities)));
  const unique = prepared.rows.map(withSolSymbol);
  const { churn } = prepared;
  const allowed = Array.isArray(addresses) && addresses.length ? new Set(addresses) : null;  const min = Number(minUsd) || 0;
  const tokens = new Map();
  const filtered = [];
  for (const row of unique) {
    // The filter lists one entry per symbol, so wrapped SOL and native SOL are
    // the same choice; the mint stays on every row.
    const key = row.symbol || shortMint(row.mint);
    const entry = tokens.get(key) ?? { mint: row.mint, symbol: key, count: 0 };
    entry.count += 1;
    tokens.set(key, entry);
    const isChurn = churn.has(transferKey(row));
    if (hideChurn && isChurn) continue;
    if (confidence && confidence !== 'all' && row.confidence !== confidence) continue;
    if (token && token !== 'all' && key !== token) continue;
    if (direction && direction !== 'all' && row.direction !== direction) continue;
    if (min > 0 && usdOf(row) < min) continue;
    if (allowed && !(allowed.has(row.from_address) || allowed.has(row.to_address))) continue;
    filtered.push({ ...row, churn: isChurn });
  }
  filtered.sort((a, b) => {
    if (sort === 'time') return (b.block_time ?? 0) - (a.block_time ?? 0);
    if (sort === 'token') {
      return String(a.symbol ?? '').localeCompare(String(b.symbol ?? '')) || (Number(b.value_usd) || 0) - (Number(a.value_usd) || 0);
    }
    return (Number(b.value_usd) || 0) - (Number(a.value_usd) || 0) || (b.block_time ?? 0) - (a.block_time ?? 0);
  });
  const offset = Math.max(0, Number(cursor) || 0);
  const page = filtered.slice(offset, offset + 50);
  const hasMore = offset + page.length < filtered.length;
  return {
    items: page,
    next_cursor: hasMore ? String(offset + page.length) : null,
    has_more: hasMore,
    total: filtered.length,
    tokens: [...tokens.values()].sort((a, b) => b.count - a.count).slice(0, 12),
  };
}

const csvCell = value => {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export async function buildCsv(base44, investigationId, ownerId) {
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation) return { csv: '', count: 0 };
  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const labels = await labelLookup(entities);
  const prepared = prepareRows(rows, investigation.wallet, exitPredicate(labels));
  const unique = prepared.rows.map(withSolSymbol);
  const { churn, churnInfo } = prepared;
  unique.sort((a, b) => (a.block_time - b.block_time) || String(a.signature).localeCompare(String(b.signature)) || (a.hop_index - b.hop_index));
  const totals = totalsOf(unique, churn);
  const final = traceToFinal(
    unique,
    churn,
    investigation.wallet,
    address => labels.get(address) ?? null,
    address => bridgeNameByProgram.get(address) ?? null,
  );
  const header = 'utc_time,signature,hop,token_symbol,token_name,mint,amount,price_usd,value_usd,price_source,confidence,note,from,to,direction,churn';
  const lines = unique.map(row => {
    const unpricedRow = row.confidence === 'unpriced';
    return [
      row.block_time ? new Date(row.block_time * 1000).toISOString() : '',
      row.signature,
      row.hop_index,
      row.symbol || shortMint(row.mint),
      row.token_name ?? '',
      row.mint,
      row.amount,
      unpricedRow ? '' : row.price_usd,
      unpricedRow ? '' : row.value_usd,
      row.source ?? '',
      row.confidence,
      row.note ?? '',
      row.from_address ?? '',
      row.to_address ?? '',
      row.direction ?? '',
      churn.has(transferKey(row)) ? 'yes' : 'no',
    ].map(csvCell).join(',');
  });
  const summary = [
    'summary',
    `actually_exited_usd,${final.usd}`,
    `actually_exited_bridges_usd,${final.bridgesUsd}`,
    `actually_exited_bridges_count,${final.bridgeCount}`,
    `actually_exited_cex_usd,${final.exchangesUsd}`,
    `actually_exited_cex_count,${final.exchangeCount}`,
    `actually_exited_counterparties_usd,${final.counterpartiesUsd}`,
    `not_traced_further_usd,${final.notTracedUsd}`,
    `not_traced_further_count,${final.notTracedCount}`,
    `flash_loan_churn_usd,${churnInfo.usd}`,
    `flash_loan_churn_transactions,${churnInfo.txCount}`,
    `flash_loan_churn_legs,${churnInfo.legs}`,
    `net_value_moved_incl_churn_usd,${totals.netMovedUsd}`,
    `gross_flow_incl_churn_usd,${totals.grossUsd}`,
    `net_value_out_excl_churn_usd,${totals.netOutUsd}`,
    `value_received_excl_churn_usd,${totals.receivedUsd}`,
    `priced_transfers,${totals.pricedCount}`,
    `unpriced_transfers,${totals.unpricedCount}`,
  ];
  return { csv: [header, ...lines, '', ...summary].join('\n'), count: unique.length };
}

// ── money flow ─────────────────────────────────────────────
// The wallet graph behind the money flow view, built from the same priced rows.
async function readInvestigationFor(entities, investigationId, ownerId) {
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  return found.items?.[0] ?? null;
}

export async function readMoneyFlow(base44, investigationId, ownerId, includeChurn = false) {
  const entities = base44.asServiceRole.entities;
  const investigation = await readInvestigationFor(entities, investigationId, ownerId);
  if (!investigation) return null;
  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const labels = await labelLookup(entities);
  return buildMoneyFlow(rows.map(withSolSymbol), {
    wallet: investigation.wallet,
    labelFor: address => labels.get(address) ?? null,
    bridgeNameFor: address => bridgeNameByProgram.get(address) ?? null,
    includeChurn,
  });
}

// One wallet's transfers for the focus panel, newest first.
export async function readWalletTransfers(base44, investigationId, ownerId, address) {
  const entities = base44.asServiceRole.entities;
  const investigation = await readInvestigationFor(entities, investigationId, ownerId);
  if (!investigation) return { items: [] };
  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const prepared = prepareRows(rows, investigation.wallet, exitPredicate(await labelLookup(entities)));
  const items = prepared.rows
    .map(withSolSymbol)
    .filter(row => row.from_address === address || row.to_address === address)
    .map(row => ({
      id: `${row.signature}|${row.hop_index}|${row.mint}`,
      time: row.block_time ?? 0,
      direction: row.from_address === address ? 'out' : 'in',
      symbol: row.symbol || 'SOL',
      amount: row.amount,
      usd: row.confidence === 'unpriced' ? null : Number(row.value_usd) || 0,
      confidence: row.confidence,
      signature: row.signature,
      from: row.from_address,
      to: row.to_address,
      churn: prepared.churn.has(transferKey(row)),
    }))
    .sort((a, b) => b.time - a.time)
    .slice(0, 60);
  return { items };
}