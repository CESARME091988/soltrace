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
import { buildValueAnalytics, prepareRows, priceIndex, reconcileSummary, totalsOf, traceToFinal, transferKey, usdOf, exitFinder } from '@/lib/value-moved-analytics';
import { reconcileBridges } from '@/lib/bridge-reconciliation';
import { bridgeHops } from '@/lib/bridge-hops';
import {
  directionOf, transferFingerprint, transferIdentity, transferLocator,
} from '@/lib/transfer-identity';
import { pendingItems } from '@/lib/pricing-continuation';
import { buildPricedCsv } from '@/lib/priced-csv';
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
      const mint = flow.token === SOL ? SOL : String(flow.token ?? '');
      if (!mint) return;
      const leg = {
        signature: row.sig,
        hopIndex: index,
        blockTime: row.time,
        mint,
        symbol: SOL_MINTS.has(mint) ? 'SOL' : tokenSymbol(mint),
        amount,
        units: units.toString(),
        from: flow.a,
        to: flow.b,
      };
      // The canonical identity is what makes two legs of one transaction distinct
      // even when they share endpoints, and what stops a duplicated page from
      // pricing the same leg twice.
      leg.key = transferIdentity(leg);
      leg.locator = transferLocator(leg);
      // The stored identity is the compact fingerprint: location plus asset and
      // exact amount. The full identity stays in memory for comparisons.
      leg.fingerprint = transferFingerprint(leg);
      if (items.has(leg.key)) return;
      items.set(leg.key, leg);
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

const bridgeNameByProgram = new Map(bridges.flatMap(bridge => (bridge.programs ?? []).map(program => [program, bridge.name])));

// The bridge hops and the round-trip instruction evidence of a saved trace, read
// from its own frozen pages. A bridge deposit is recognised from the transaction
// it came in, so the financial engine is given the same evidence the detector
// uses instead of inferring a bridge from a receiving address alone.
const evidenceCache = new Map();

async function traceEvidenceOf(entities, investigation) {
  if (!investigation?.id) return { hops: [], evidence: null };
  // The frozen pages do not change between requests, so one read serves the
  // analytics, the summary and every table page of the same investigation.
  const cacheKey = `${investigation.id}:${investigation.pages_done ?? 0}`;
  const cached = evidenceCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 60000) return cached.value;
  const records = [];
  let cursor;
  do {
    const page = await entities.InvestigationPage.filter({ investigation_id: investigation.id }, { limit: 500, cursor });
    records.push(...page.items);
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  const rows = decodeInvestigationPages(records).flatMap(page => page.rows ?? []);
  const view = { root: investigation.wallet, rows };
  const hidden = poisoning(view).hidden;
  const evidence = new Map(rows.map(row => [row.sig, { programs: row.programs ?? [], type: row.type ?? '', source: row.source ?? '' }]));
  const value = { hops: bridgeHops(view, { hidden }), evidence };
  evidenceCache.set(cacheKey, { at: Date.now(), value });
  return value;
}

// A leg that lands at a bridge, a labeled exchange, or that a detected hop used
// is an exit, never churn.
const exitPredicate = (labels, bridge = null) => exitFinder(
  address => labels.get(address) ?? null,
  address => bridgeNameByProgram.get(address) ?? null,
  bridge?.byLocator ?? null,
);

// The summary written when a pricing run finishes. It is built by the same
// reconciliation every read uses, so the blob and the screen state one set of
// figures: confirmed value only, with the withheld populations counted apart.
async function summarize(entities, investigation, rows) {
  const wallet = investigation.wallet;
  const labels = await labelLookup(entities);
  const decorated = rows.map(withSolSymbol);
  const trace = await traceEvidenceOf(entities, investigation);
  const bridge = reconcileBridges({ hops: trace.hops, rows: decorated, wallet });
  const analytics = buildValueAnalytics({
    rows: decorated,
    wallet,
    labelFor: address => labels.get(address) ?? null,
    bridgeNameFor: address => bridgeNameByProgram.get(address) ?? null,
    hops: trace.hops,
    evidence: trace.evidence,
  });
  const totals = analytics.totals;
  const prepared = prepareRows(decorated, wallet, exitPredicate(labels, bridge));
  const counterparties = summarizeCounterparties(prepared.rows, wallet, { churn: prepared.churn });
  const directionCounts = {
    in: 0, out: 0, self: 0, peer: 0, unknown: 0,
  };
  for (const row of prepared.rows) directionCounts[directionOf(row, wallet)] += 1;
  return {
    // Subject only: what the investigated wallet actually sent and received.
    totalUsd: totals.grossUsd,
    // Transaction wide: every priced leg, whoever its endpoints are.
    transactionUsd: totals.transactionGrossUsd,
    thirdPartyUsd: totals.thirdPartyUsd,
    thirdPartyCount: totals.thirdPartyCount,
    directionCounts,
    pricedCount: totals.pricedCount,
    unpricedCount: totals.unpricedCount,
    perWallet: [...counterparties.byAddress.values()]
      .map(entry => ({
        address: entry.address,
        usd: round((entry.outUsd ?? 0) + (entry.inUsd ?? 0), 2),
        count: entry.count,
        cluster: labels.get(entry.address)?.entity ?? '',
      }))
      .sort((a, b) => b.usd - a.usd)
      .slice(0, 8),
    toExchangesUsd: totals.exitedExchangesUsd ?? 0,
    // Net of verified refunds, from the reconciliation rather than the gross
    // deposit figure, so a returned request can never read as an exit.
    toBridgesUsd: bridge?.metrics?.outboundNetUsd ?? totals.exitedBridgesUsd ?? 0,
    // Value held out of every figure above, and why.
    unresolvedUsd: totals.unresolvedPotentialUsd,
    unresolvedLegs: totals.unresolvedCount,
    valuationConflictLegs: totals.valuationConflictCount,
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
  identity: item.fingerprint ?? transferFingerprint(item),
  units: item.units,
  chain: 'solana',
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
  // Rows are kept per location and compared by content, so a stored row that only
  // shares a location can never suppress a different transfer on resume.
  const storedRows = [];
  const remember = row => { storedRows.push(row); };
  let pricedCount = 0;
  let unpricedCount = 0;
  let totalUsd = 0;
  let cursor;
  do {
    const page = await entities.PricedTransfer.filter({ investigation_id: investigationId, owner_id: ownerId, run_id: id }, { limit: 500, cursor });
    for (const row of page.items ?? []) {
      remember(row);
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

  // A transfer is done only when a stored row describes the same transfer: same
  // location, asset, endpoints and exact amount. Everything else is pending.
  const { pending } = pendingItems(items, storedRows);

  // Every pending transfer of a mint is priced from one ranged history call.
  const groups = new Map();
  for (const item of pending) {
    const list = groups.get(item.mint);
    if (list) list.push(item);
    else groups.set(item.mint, [item]);
  }

  let retryAfter = 0;
  let rateLimited = false;
  let mintsDone = 0;
  let written = 0;
  if (!budgetExhausted) {
    for (const [mint, list] of groups) {
      if (mintsDone >= MAX_MINTS_PER_CALL || outOfTime()) break;
      try {
        const meta = await resolveTokenMeta(entities, mint);
        const results = await priceMint(entities, mint, list);
        const records = results.map(result => toRecord(result.item, result, investigationId, ownerId, id, meta));
        for (let i = 0; i < records.length; i += 100) await entities.PricedTransfer.bulkCreate(records.slice(i, i + 100));
        for (const record of records) {
          remember(record);
          written += 1;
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

  const remaining = Math.max(0, pending.length - written);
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

// The figures carry exact base-unit BigInts. A server function response has to be
// serialisable, and a BigInt is not, so the payload leaves with plain numbers.
export const withoutBigInt = value => {
  // A function cannot cross to the browser, and nothing on the page can call it,
  // so it leaves the payload instead of failing the whole response.
  if (typeof value === 'function') return undefined;
  if (typeof value === 'bigint') return Number(value);
  if (Array.isArray(value)) return value.map(withoutBigInt);
  if (value instanceof Map) return new Map([...value].map(([key, item]) => [key, withoutBigInt(item)]));
  if (value instanceof Set) return new Set([...value].map(withoutBigInt));
  if (value && typeof value === 'object') {
    const out = { ...value };
    for (const key of Object.keys(out)) out[key] = withoutBigInt(out[key]);
    return out;
  }
  return value;
};

// One read per investigation per short window. Opening a report asks for the
// stored payload several times (the summary, the priced table and the retry that
// waits for a run to finish), and each read re-loaded every priced record, which
// tripped the per-caller request cap and the worker memory limit on long traces.
// Concurrent callers share one in-flight read and a result is reused briefly.
const valueCache = new Map();
const VALUE_TTL = 20000;

export function readValueMoved(base44, investigationId, ownerId) {
  const key = `${investigationId}:${ownerId}`;
  const now = Date.now();
  for (const [cacheKey, entry] of valueCache) if (now - entry.at > VALUE_TTL * 3) valueCache.delete(cacheKey);
  const cached = valueCache.get(key);
  if (cached?.pending) return cached.pending;
  if (cached?.value && now - cached.at < VALUE_TTL) return Promise.resolve(cached.value);
  const pending = readValueMovedUncached(base44, investigationId, ownerId)
    .then(value => { valueCache.set(key, { at: Date.now(), value }); return value; })
    .catch(error => { valueCache.delete(key); throw error; });
  valueCache.set(key, { at: now, pending });
  return pending;
}

async function readValueMovedUncached(base44, investigationId, ownerId) {
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation) return { summary: null, chips: {}, edgeTotals: {}, counts: null, tokens: {}, counterparties: [], counterpartyScope: null };
  const stored = investigation.valueMovedSummary ?? null;
  if (!stored) return { summary: null, chips: {}, edgeTotals: {}, counts: null, stale: false, tokens: {}, counterparties: [], counterpartyScope: null };
  // The trace grew past what the figures cover (a resumed run), and the owner
  // has not yet accepted the older pricing.
  const covered = stored.ackPages ?? stored.tracePages;
  const stale = Number.isFinite(covered) ? (investigation.pages_done ?? 0) > covered : false;

  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const wallet = investigation.wallet;
  // One chip per transfer leg, keyed by the leg's own identity. Two legs of one
  // transaction that share endpoints but differ in size or asset keep their own
  // price; a key that would carry two different legs is left ambiguous.
  const index = priceIndex(rows, wallet);
  const { chips, edgeTotals, sources, counts } = index;
  // Deduped, round-trip-aware figures for the headline and the new visuals.
  // The stored summary keeps its own (gross) meaning for older traces.
  const labels = await labelLookup(entities);
  // The same bridge and round-trip evidence the trace carries, so a deposit to an
  // unlabelled bridge account is still classified as a bridge deposit here.
  const trace = await traceEvidenceOf(entities, investigation);
  const bridge = reconcileBridges({ hops: trace.hops, rows: rows.map(withSolSymbol), wallet });
  const analyticsOf = includeChurn => buildValueAnalytics({
    rows: rows.map(withSolSymbol),
    wallet,
    labelFor: address => labels.get(address) ?? null,
    bridgeNameFor: address => bridgeNameByProgram.get(address) ?? null,
    includeChurn,
    hops: trace.hops,
    evidence: trace.evidence,
  });
  const analytics = analyticsOf(false);
  // Per-counterparty historical totals over the same deduped, churn-free legs the
  // analytics use, so a counterparty share in the Overview and a total in the KPI
  // strip are the same population on the same basis. Local computation only: no
  // price request is made here.
  const prepared = prepareRows(
    rows.map(withSolSymbol),
    wallet,
    exitFinder(address => labels.get(address) ?? null, address => bridgeNameByProgram.get(address) ?? null, bridge.byLocator),
  );
  for (const row of prepared.rows) {
    const chip = chips[transferLocator(row)];
    if (chip && prepared.churn.has(transferIdentity(row))) chip.churn = true;
  }
  const counterparties = summarizeCounterparties(prepared.rows, wallet, { churn: prepared.churn });
  // The stored blob is a snapshot of the run that wrote it. Its dollar fields are
  // recomputed from the stored transfer records on every read, so reopening an
  // investigation can never present an older, unreconciled figure as current.
  const summary = reconcileSummary(stored, analytics, [...counterparties.byAddress.values()]);
  // The request-level reconciliation travels with the figures, so the KPI strip,
  // the money flow, the report and the CSV read one bridge population instead of
  // each counting the detected hops for itself.
  summary.toBridgesUsd = bridge.metrics.outboundNetUsd;
  summary.bridgeInitiatedUsd = bridge.metrics.outboundUsd;
  summary.bridgeRefundedUsd = bridge.metrics.outboundRefundedUsd;
  summary.bridgeNetOutstandingUsd = bridge.metrics.outboundNetUsd;
  summary.bridgeSettledUsd = bridge.metrics.outboundSettledUsd;
  summary.bridgeRequests = bridge.metrics.uniqueRequests;
  summary.bridgeVerifiedSettlements = bridge.metrics.verifiedSettlements;
  summary.bridgeRefundedRequests = bridge.metrics.refundedRequests + bridge.metrics.partiallyRefundedRequests;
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
    sources,
    counts,
    ambiguous: index.ambiguous,
    // How many stored records became how many transfers, and what was duplicated,
    // conflicting or unresolved. The UI states incomplete coverage from this.
    reconcile: index.reconcile,
    // The bridge requests behind the exit figures: one row per request, with the
    // legs it used, its refund, its settlement state and the evidence for its
    // direction. Read-only output of the reconciliation, not a second calculation.
    bridge: { metrics: bridge.metrics, requests: bridge.requests },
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
  const trace = await traceEvidenceOf(entities, investigation);
  const bridge = reconcileBridges({ hops: trace.hops, rows, wallet: investigation.wallet });
  const prepared = prepareRows(rows, investigation.wallet, exitPredicate(await labelLookup(entities), bridge));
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
    // A counterparty filter is a question about the subject's own relationship
    // with that wallet. A leg between two third parties that happens to mention
    // the address is transaction context, not that relationship, so it is not
    // part of the answer.
    if (allowed) {
      const touches = allowed.has(row.from_address) || allowed.has(row.to_address);
      const subjectInvolved = row.from_address === investigation.wallet || row.to_address === investigation.wallet;
      const external = row.from_address !== row.to_address;
      if (!touches || !subjectInvolved || !external) continue;
    }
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

export async function buildCsv(base44, investigationId, ownerId) {
  const entities = base44.asServiceRole.entities;
  const found = await entities.Investigation.filter({ id: investigationId, owner_id: ownerId }, { limit: 1 });
  const investigation = found.items?.[0];
  if (!investigation) return { csv: '', count: 0 };
  const rows = await hydrateTokenMeta(entities, await readAllPriced(entities, investigationId, ownerId));
  const labels = await labelLookup(entities);
  const trace = await traceEvidenceOf(entities, investigation);
  const bridge = reconcileBridges({ hops: trace.hops, rows, wallet: investigation.wallet });
  const prepared = prepareRows(rows, investigation.wallet, exitPredicate(labels, bridge));
  const unique = prepared.rows.map(withSolSymbol);
  const { churn, churnInfo } = prepared;
  unique.sort((a, b) => (a.block_time - b.block_time) || String(a.signature).localeCompare(String(b.signature)) || (a.hop_index - b.hop_index));
  // The file states the confirmed population, and discloses the two populations
  // held out of it, so its summary block matches the screen exactly.
  const totals = totalsOf(unique, churn, prepared.reconcile, prepared);
  const final = traceToFinal(
    unique,
    churn,
    investigation.wallet,
    address => labels.get(address) ?? null,
    address => bridgeNameByProgram.get(address) ?? null,
    bridge,
  );
  // One serializer for the file, exercised by the tests through the same function
  // the export uses, so the file and the screen can never drift apart.
  return buildPricedCsv({
    rows: unique,
    churn,
    churnInfo,
    totals,
    final,
    reconcile: prepared.reconcile,
    bridge,
  });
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
  const trace = await traceEvidenceOf(entities, investigation);
  const bridge = reconcileBridges({ hops: trace.hops, rows, wallet: investigation.wallet });
  return buildMoneyFlow(rows.map(withSolSymbol), {
    wallet: investigation.wallet,
    labelFor: address => labels.get(address) ?? null,
    bridgeNameFor: address => bridgeNameByProgram.get(address) ?? null,
    includeChurn,
    bridge,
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