import { formatUnits } from '@/components/Amount';
import { tokenName } from '@/lib/trace-model';
import { matchBridge, orderDestination } from '@/lib/bridges';
import { isCexCategory } from '@/lib/entity-labels';
import { WRAPPED_SOL_MINT } from '@/lib/known-accounts';
import { usd } from '@/lib/money-format';

const stables = new Set([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
]);
// Some flows carry the ticker instead of the mint, so both are recognized.
const stableTickers = new Set(['USDC', 'USDT', 'USDC.E', 'USDT0']);

const STABLE_DECIMALS = 6;
const SOL_LAMPORTS = 9;

export const isStable = token => stables.has(token) || stableTickers.has(String(token ?? '').toUpperCase());

// A stablecoin is worth a dollar per whole token whatever its decimals, so it
// always has a USD value even before any pricing run has reached it.
export function usdValue(token, units, decimals, solPrice) {
  const raw = Number(formatUnits(units, decimals).replaceAll(',', ''));
  if (!Number.isFinite(raw) || raw > 1e12) return null;
  if (isStable(token)) return raw;
  if (token === 'SOL' && Number(decimals) === SOL_LAMPORTS && solPrice) return raw * solPrice;
  return null;
}

// One price lookup for the whole document: the historical price when the
// transfer has been priced, otherwise the same live estimate the timeline uses
// (a stablecoin is $1, SOL uses the current price). null means no value is known.
export const transferUsd = (f, solPrice, chip = null) => {
  if (chip && chip.c !== 'unpriced' && chip.v != null) return chip.v;
  return usdValue(f.token, f.units, f.decimals, solPrice);
};

// A stablecoin's peg is not a historical price. Only a stored price point or a
// live market price (SOL) may value a transfer on a confirmed historical
// surface; a stablecoin with no price point stays unvalued rather than being
// assumed to be worth a dollar.
export const transferUsdConfirmed = (f, solPrice, chip = null) => {
  if (chip && chip.c !== 'unpriced' && chip.v != null) return chip.v;
  const raw = Number(formatUnits(f.units, f.decimals).replaceAll(',', ''));
  if (!Number.isFinite(raw) || raw > 1e12) return null;
  if (f.token === 'SOL' && Number(f.decimals) === SOL_LAMPORTS && solPrice) return raw * solPrice;
  return null;
};

export const formatUsd = value => usd(value);

export const amountText = (units, decimals, token) => `${formatUnits(units, decimals)} ${tokenName(token)}`;

// The tokens a wallet actually traded, busiest first: SOL, wrapped SOL and
// stablecoins are never the token contract of a trace.
export const tradedMints = (peers, count = 5) => {
  const counts = new Map();
  for (const [, flows] of peers) {
    for (const dir of ['in', 'out']) {
      for (const item of flows[dir]) {
        const mint = item.token;
        if (!mint || mint === 'SOL' || mint === WRAPPED_SOL_MINT || isStable(mint) || String(mint).length < 32) continue;
        counts.set(mint, (counts.get(mint) ?? 0) + 1);
      }
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, count).map(([mint]) => mint);
};

// ── bridges ────────────────────────────────────────────────
export function bridgedOut(view) {
  const out = [];
  for (const row of view.rows) {
    if (row.failed) continue;
    const bridge = matchBridge(row);
    if (!bridge) continue;
    const order = row.orders?.[0] ?? null;
    for (const f of row.transfers) {
      if (f.a !== view.root || f.b === view.root || BigInt(f.units) <= 0n) continue;
      out.push({
        key: `${row.sig}:${f.b}:${f.token}:${f.units}`,
        signature: row.sig,
        time: row.time,
        bridge,
        token: f.token,
        units: f.units,
        decimals: f.decimals,
        program: f.b,
        order,
        parsedDestination: orderDestination(order),
      });
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

// Totals sum decimal-adjusted token amounts: a 6-decimal token is always read
// in whole units, never in raw base units.
export function bridgeTotals(list) {
  const map = new Map();
  for (const item of list) {
    const key = `${item.bridge.id}:${item.token}`;
    const decimals = Number.isInteger(item.decimals) ? item.decimals : 0;
    const entry = map.get(key) ?? { bridge: item.bridge, token: item.token, decimals, units: 0n, count: 0 };
    if (decimals > entry.decimals) {
      entry.units *= 10n ** BigInt(decimals - entry.decimals);
      entry.decimals = decimals;
    }
    entry.units += BigInt(item.units) * 10n ** BigInt(entry.decimals - decimals);
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => (a.bridge.name.localeCompare(b.bridge.name) || b.count - a.count));
}

// ── address poisoning ──────────────────────────────────────
// Address poisoning copies the leading four characters or the last four of a
// real counterparty, whichever end a wallet shows when it truncates an address.
const nearMatch = (a, b) => a !== b && a.length > 8 && b.length > 8 && (a.slice(0, 4) === b.slice(0, 4) || a.slice(-4) === b.slice(-4));

// The amount a poisoning transfer uses, and only that amount: a whisper of SOL
// or a stablecoin worth under a cent. Everything else is a real transfer, so
// 1,286 tokens sent with 0.00078 SOL of rent is never dust, and a token with no
// price is unknown, which is not the same as worthless.
const SOL_TINY = 100_000n; // 0.0001 SOL
const STABLE_TINY = 10_000n; // $0.01 in a six-decimal stablecoin
export const isTinyAmount = f => {
  const units = BigInt(f.units);
  if (units <= 0n) return true;
  if (f.token === 'SOL') return units < SOL_TINY;
  return isStable(f.token) && Number(f.decimals) === STABLE_DECIMALS && units < STABLE_TINY;
};

export const isDust = f => {
  const units = BigInt(f.units);
  if (units <= 0n) return true;
  const decimals = Number(f.decimals ?? 0);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 12) return false;
  const oneToken = 10n ** BigInt(decimals);
  if (f.token === 'SOL') return units < 1_000_000n;
  if (isStable(f.token)) return units < (decimals === STABLE_DECIMALS ? 1_000_000n : oneToken);
  return units < oneToken;
};

// What each address did with the traced wallet: how many real (non-dust)
// transfers it has and when it first appeared. Behaviour decides which side of a
// lookalike pair is real, never the order the rows happen to arrive in.
function addressBehaviour(view) {
  const stats = new Map();
  const entry = address => {
    if (!stats.has(address)) stats.set(address, { nonDust: 0, dust: 0, firstNonDust: Infinity, first: Infinity });
    return stats.get(address);
  };
  for (const row of view.rows) {
    const time = row.time > 0 ? row.time : Infinity;
    for (const f of row.transfers) {
      const other = f.a === view.root ? f.b : f.b === view.root ? f.a : null;
      if (!other || other === view.root) continue;
      const item = entry(other);
      if (time < item.first) item.first = time;
      if (isTinyAmount(f)) item.dust += 1;
      else {
        item.nonDust += 1;
        if (time < item.firstNonDust) item.firstNonDust = time;
      }
    }
  }
  return stats;
}

export function poisoning(view) {
  const stats = addressBehaviour(view);
  // The real counterparties: addresses the wallet did real business with, the
  // busiest first so the most likely original wins a shared prefix.
  const real = [...stats.entries()]
    .filter(([, item]) => item.nonDust > 0)
    .sort((a, b) => b[1].nonDust - a[1].nonDust || a[1].firstNonDust - b[1].firstNonDust)
    .map(([address]) => address);
  const realFor = lookalike => real.find(address => nearMatch(address, lookalike)) ?? null;
  const hidden = new Set();
  const attempts = [];
  const lookalikes = new Set();
  for (const row of view.rows) {
    if (row.failed) continue;
    const flows = row.transfers ?? [];
    // Only inbound tiny transfers count, never one the wallet sent.
    const legs = flows.filter(f => f.b === view.root && f.a !== view.root && f.a !== f.b && isTinyAmount(f));
    if (!legs.length) continue;
    // A transaction that also moves a real amount is a real transfer.
    if (flows.some(f => f.a !== f.b && (f.a === view.root || f.b === view.root) && !isTinyAmount(f))) continue;
    // No matching real counterparty means no lookalike: the row is left alone.
    const matched = legs.filter(f => realFor(f.a));
    if (!matched.length) continue;
    hidden.add(row.sig);
    for (const f of matched) {
      attempts.push({ signature: row.sig, time: row.time, lookalike: f.a, real: realFor(f.a), token: f.token, units: f.units, decimals: f.decimals });
      lookalikes.add(f.a);
    }
  }
  return { hidden, attempts, lookalikes: [...lookalikes] };
}

// One wording for the poisoning count, shared by the header, Signals and the
// transfers table so the three never print different numbers.
export function poisonLine(poisoning) {
  const addresses = poisoning?.lookalikes?.length ?? 0;
  const dust = poisoning?.attempts?.length ?? 0;
  if (!dust) return '';
  return `${addresses} lookalike ${addresses === 1 ? 'address' : 'addresses'} sent ${dust} dust ${dust === 1 ? 'transfer' : 'transfers'} (hidden)`;
}

export function withoutRows(view, hidden) {
  if (!hidden.size) return view;
  return { ...view, rows: view.rows.filter(row => !hidden.has(row.sig)) };
}

// ── likely exchange deposit address ────────────────────────
const percent = ratio => `${Math.round(ratio * 100)}%`;

const FORWARD_WINDOW = 6 * 3600;

// A deposit reason reads best in whole tokens: 287,133 USDC, not 287,133.446053.
const compactAmount = (units, decimals, token) => {
  const value = Number(formatUnits(units, decimals).replaceAll(',', ''));
  if (!Number.isFinite(value)) return amountText(units, decimals, token);
  if (value >= 1000) return `${Math.round(value).toLocaleString('en-US')} ${tokenName(token)}`;
  return amountText(units, decimals, token);
};

export function likelyDeposits(view, labelFor, forwarding = null, solPrice = null, limit = 4) {
  const flows = new Map();
  const add = (address, entry) => {
    if (!flows.has(address)) flows.set(address, { in: [], out: [] });
    flows.get(address)[entry.dir].push(entry);
  };
  for (const row of view.rows) {
    if (row.failed) continue;
    for (const f of row.transfers) {
      if (f.a === f.b || BigInt(f.units) <= 0n) continue;
      add(f.b, { ...f, t: row, dir: 'in' });
      add(f.a, { ...f, t: row, dir: 'out' });
    }
  }
  // Counterparty pages read on demand: what a large recipient did next.
  for (const [address, rows] of forwarding ?? []) {
    for (const row of rows) {
      if (row.failed) continue;
      for (const f of row.transfers) {
        if (f.a !== address || f.a === f.b || BigInt(f.units) <= 0n) continue;
        add(address, { ...f, t: row, dir: 'out' });
      }
    }
  }
  const found = [];
  for (const [address, flow] of flows) {
    if (!flow.in.length || !flow.out.length) continue;
    const counterparties = new Set([...flow.in.map(f => f.a), ...flow.out.map(f => f.b)]
      .filter(peer => !isCexCategory(labelFor(peer)?.category)));
    if (counterparties.size > 5) continue;
    const inflows = flow.in
      .map(inflow => ({ inflow, usd: usdValue(inflow.token, inflow.units, inflow.decimals, solPrice) }))
      .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || Number(BigInt(b.inflow.units) - BigInt(a.inflow.units)));
    for (const { inflow, usd: inflowUsd } of inflows) {
      // The largest forward by USD value decides the reason, whichever token it is.
      const forwards = flow.out
        .filter(out => out.t.time >= inflow.t.time && out.t.time - inflow.t.time <= FORWARD_WINDOW && isCexCategory(labelFor(out.b)?.category))
        .map(out => ({ out, usd: usdValue(out.token, out.units, out.decimals, solPrice) }))
        .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || Number(BigInt(b.out.units) - BigInt(a.out.units)));
      if (!forwards.length) continue;
      const largest = forwards[0];
      const ratio = inflowUsd && largest.usd != null
        ? largest.usd / inflowUsd
        : largest.out.token === inflow.token
          ? Number(BigInt(largest.out.units)) / Number(BigInt(inflow.units))
          : null;
      if (!Number.isFinite(ratio) || ratio < 0.9) continue;
      const minutes = Math.max(1, Math.floor((largest.out.t.time - inflow.t.time) / 60));
      const confidence = ratio >= 0.98 && counterparties.size <= 2 ? 'high' : ratio >= 0.95 && counterparties.size <= 4 ? 'medium' : 'low';
      const exchange = labelFor(largest.out.b)?.entity ?? 'a labeled exchange';
      found.push({
        address,
        confidence,
        token: inflow.token,
        received: inflow.units,
        decimals: inflow.decimals,
        forwardedUnits: largest.out.units,
        forwardedToken: largest.out.token,
        forwardedDecimals: largest.out.decimals,
        usd: largest.usd ?? null,
        ratio,
        minutes,
        counterparties: counterparties.size,
        exchange,
        exitAddress: largest.out.b,
        exitSignature: largest.out.t.sig,
        reason: `Received ${compactAmount(inflow.units, inflow.decimals, inflow.token)}, forwarded ${percent(Math.min(ratio, 1))} to ${exchange} ${minutes} min later.`,
      });
      break;
    }
  }
  return found.sort((a, b) => (a.address === view.root ? -1 : b.address === view.root ? 1 : 0)).slice(0, limit);
}

// ── timeline ───────────────────────────────────────────────
export function buildTimeline(view, labelFor, solPrice) {
  const entries = [];
  for (const row of view.rows) {
    if (row.failed) continue;
    // The leg's own index identifies it inside its transaction, so two identical
    // transfers of one transaction stay two rows and are priced separately.
    for (const [legIndex, f] of (row.transfers ?? []).entries()) {
      if (f.a === f.b || BigInt(f.units) <= 0n) continue;
      const inbound = f.b === view.root;
      if (!inbound && f.a !== view.root) continue;
      const counterparty = inbound ? f.a : f.b;
      entries.push({
        key: `${row.sig}:${legIndex}`,
        legIndex,
        time: row.time,
        inbound,
        token: f.token,
        units: f.units,
        decimals: f.decimals,
        counterparty,
        label: labelFor(counterparty),
        usd: transferUsdConfirmed(f, solPrice),
        signature: row.sig,
        // Only a memo the subject signed is the wallet's own statement; one
        // written by a counterparty is not attributed to it.
        memo: row.bySubject === false ? null : row.memo ?? null,
      });
    }
  }
  return entries.sort((a, b) => b.time - a.time);
}

export function largestFlows(entries, count = 5) {
  return [...entries]
    .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || Number(BigInt(b.units) - BigInt(a.units)))
    .slice(0, count);
}

const humanGap = seconds => {
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} h`;
  return `${Math.round(seconds / 86400)} d`;
};

export function timelineGaps(entries, labelFor, count = 4) {
  const ascending = [...entries].sort((a, b) => a.time - b.time);
  const gaps = [];
  for (let i = 1; i < ascending.length && gaps.length < count; i += 1) {
    const previous = ascending[i - 1];
    const current = ascending[i];
    if (!previous.inbound || current.inbound) continue;
    const label = labelFor(current.counterparty);
    if (!label || !isCexCategory(label.category)) continue;
    gaps.push({
      key: current.key,
      text: `Exit to ${label.entity} ${humanGap(current.time - previous.time)} after funding.`,
      seconds: current.time - previous.time,
    });
  }
  return gaps;
}