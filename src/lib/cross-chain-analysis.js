// Shared (client + server) EVM analysis: the poisoning / spoof filter, outbound
// hop classification, exit reconciliation and the inflow matcher. Pure
// functions only, so the wallet job and the browser read the same rules.
import { formatUnits } from '@/components/Amount';
import { allowlistedAddresses, verifiedToken, infrastructureLabel, isInfrastructure } from '@/lib/cross-chain-config';

export const toNumber = (units, decimals = 0) => {
  try {
    const value = Number(formatUnits(String(units ?? '0'), Number(decimals) || 0).replaceAll(',', ''));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
};

export const tokenText = (units, decimals, symbol) => `${formatUnits(String(units ?? '0'), Number(decimals) || 0)} ${symbol ?? ''}`.trim();

export const toBig = value => {
  try {
    return BigInt(String(value ?? '0').split('.')[0] || '0');
  } catch {
    return 0n;
  }
};

export const DUST_NATIVE_WEI = 100000000000000n; // 0.0001 ETH
export const KNOWN_COUNTERPARTY_WEI = 1000000000000000n; // 0.001 ETH

const lower = value => String(value ?? '').trim().toLowerCase();
const strip = value => lower(value).replace(/^0x/, '');

// ── R2: lookalike addresses ────────────────────────────────
export function lookalike(candidate, reference) {
  const a = strip(candidate);
  const b = strip(reference);
  if (!a || !b || a === b || a.length !== 40 || b.length !== 40) return false;
  let lead = 0;
  while (lead < 40 && a[lead] === b[lead]) lead += 1;
  let trail = 0;
  while (trail < 40 && a[39 - trail] === b[39 - trail]) trail += 1;
  return lead >= 3 && trail >= 3 && lead + trail >= 6;
}

// ── R3: fake tickers ───────────────────────────────────────
const CYRILLIC = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ԛ: 'q', ԝ: 'w', һ: 'h', ӏ: 'l' };
const GREEK = { α: 'a', β: 'b', ε: 'e', ζ: 'z', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', γ: 'y', μ: 'u', ω: 'w' };
const TICKERS = ['ETH', 'WETH', 'USDC', 'USDT', 'DAI'];

export function normalizeTicker(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0400-\u04ff]/g, ch => CYRILLIC[ch.toLowerCase()] ?? ch)
    .replace(/[\u0370-\u03ff]/g, ch => GREEK[ch.toLowerCase()] ?? ch)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function editDistance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return rows[a.length][b.length];
}

export function spoofTicker(symbol, name) {
  for (const value of [symbol, name]) {
    const raw = String(value ?? '');
    if (!raw) continue;
    // Any non-ASCII letter in a ticker is a mixed-script imitation.
    if (/[^\x20-\x7E]/.test(raw)) return true;
    const normalized = normalizeTicker(raw);
    if (!normalized) continue;
    if (TICKERS.includes(normalized)) return true;
    if (TICKERS.some(ticker => editDistance(normalized, ticker) <= 1)) return true;
  }
  return false;
}

const isDustToken = (amount, decimals) => {
  const value = toNumber(amount, decimals);
  return value > 0 && value < 1;
};

// Applies R1..R5 in order, first match wins. Returns the kept activity plus the
// muted list and the notes that must stay visible.
export function filterEvmActivity({ address, chainId, reference = [], transactions = [], internal = [], tokenTransfers = [] }) {
  const self = lower(address);
  const allow = allowlistedAddresses(chainId);
  const references = [...new Set([self, ...reference.map(lower)].filter(Boolean))];
  const muted = [];
  const notes = [];
  const hiddenContracts = new Map();
  const known = new Set(references);

  const mute = (entry, kind, item) => muted.push({ ...entry, kind, item });

  const keptTokens = [];
  for (const transfer of tokenTransfers) {
    const from = lower(transfer.from);
    const to = lower(transfer.to);
    const contract = lower(transfer.contract);
    const peer = from === self ? to : to === self ? from : null;
    const amount = String(transfer.amount ?? '0');
    if (from !== self && to !== self) continue;
    if (toBig(amount) === 0n) {
      mute({ rule: 'zero_value', detail: 'ERC-20 transfer of 0 tokens', matchedTo: peer ?? '' }, 'token', transfer);
      continue;
    }
    if (peer && references.some(reference => lookalike(peer, reference))) {
      if (from === self) {
        notes.push(`This wallet sent funds to an address that resembles ${references.find(reference => lookalike(peer, reference))}.`);
        keptTokens.push(transfer);
      } else {
        mute({ rule: 'lookalike_address', detail: 'Look-alike address', matchedTo: references.find(reference => lookalike(peer, reference)) ?? '' }, 'token', transfer);
      }
      continue;
    }
    const verified = allow.has(contract);
    if (!verified) {
      hiddenContracts.set(contract, transfer.symbol ?? transfer.name ?? 'Unverified token');
      if (spoofTicker(transfer.symbol, transfer.name)) {
        mute({ rule: 'spoof_token', detail: `Fake ${String(transfer.symbol ?? transfer.name ?? 'token').slice(0, 18)} token`, matchedTo: contract }, 'token', transfer);
        continue;
      }
      if (!transfer.signedByTraced) {
        mute({ rule: 'third_party_event', detail: 'Unlisted token transfer the wallet did not sign', matchedTo: contract }, 'token', transfer);
        continue;
      }
    }
    if (isDustToken(amount, transfer.decimals) && !verified && !known.has(peer ?? '') && from !== self) {
      mute({ rule: 'dust', detail: 'Dust from an address with no prior interaction', matchedTo: peer ?? '' }, 'token', transfer);
      continue;
    }
    keptTokens.push(transfer);
  }

  const keptTx = [];
  for (const tx of transactions) {
    const from = lower(tx.from);
    const to = lower(tx.to);
    if (from !== self && to !== self) continue;
    const peer = from === self ? to : from;
    const value = toBig(tx.value);
    if (value === 0n && (!tx.input || tx.input === '0x')) {
      mute({ rule: 'zero_value', detail: 'Zero-value transaction with no call', matchedTo: peer }, 'transaction', tx);
      continue;
    }
    if (peer && references.some(reference => lookalike(peer, reference))) {
      if (from === self) {
        notes.push(`This wallet sent funds to an address that resembles ${references.find(reference => lookalike(peer, reference))}.`);
        keptTx.push(tx);
      } else {
        mute({ rule: 'lookalike_address', detail: 'Look-alike address', matchedTo: references.find(reference => lookalike(peer, reference)) ?? '' }, 'transaction', tx);
      }
      continue;
    }
    if (from !== self && value > 0n && value < DUST_NATIVE_WEI && !known.has(peer)) {
      mute({ rule: 'dust', detail: 'Dust from an address with no prior interaction', matchedTo: peer }, 'transaction', tx);
      continue;
    }
    keptTx.push(tx);
  }

  const keptInternal = [];
  for (const trace of internal) {
    const from = lower(trace.from);
    const to = lower(trace.to);
    if (from !== self && to !== self) continue;
    const peer = from === self ? to : from;
    if (toBig(trace.value) === 0n) continue;
    if (peer && references.some(reference => lookalike(peer, reference)) && from !== self) {
      mute({ rule: 'lookalike_address', detail: 'Look-alike address', matchedTo: references.find(reference => lookalike(peer, reference)) ?? '' }, 'internal', trace);
      continue;
    }
    keptInternal.push(trace);
  }

  return {
    muted,
    notes: [...new Set(notes)],
    hiddenTokenCount: hiddenContracts.size,
    transactions: keptTx,
    internal: keptInternal,
    tokenTransfers: keptTokens,
  };
}

// ── outbound hops ──────────────────────────────────────────
export function classifyHops(hops, { bridgedIn = 0, balance = 0 } = {}) {
  const recipients = new Map();
  for (const hop of hops) {
    if (!recipients.has(hop.to)) recipients.set(hop.to, []);
    recipients.get(hop.to).push(hop);
  }
  return hops.map(hop => {
    const sameRecipient = recipients.get(hop.to) ?? [];
    let label = 'Forward';
    let stopReason = '';
    if (lower(hop.to) === lower(hop.from)) {
      label = 'Sent to itself';
      stopReason = 'self_send';
    } else if (isInfrastructure(hop.to)) {
      label = infrastructureLabel(hop.to);
      stopReason = 'infrastructure';
    } else if (hop.contract) {
      label = 'Contract interaction';
      stopReason = 'contract';
    } else if (bridgedIn > 0 && hop.native >= bridgedIn * 0.9) {
      label = 'Sweep';
    } else if (sameRecipient.length > 1 && Math.max(...sameRecipient.map(item => item.time)) - Math.min(...sameRecipient.map(item => item.time)) <= 600) {
      label = 'Sweep';
    } else {
      const larger = sameRecipient.find(other => other !== hop && other.native >= hop.native * 10 && Math.abs(other.time - hop.time) <= 86400);
      const small = hop.native <= Math.max(balance * 0.01, 0) || hop.native <= 1;
      if (larger && small) label = 'Small transfer before a larger one';
      else if (new Set(hops.filter(other => Math.abs(other.time - hop.time) <= 3600).map(other => other.to)).size >= 3) label = 'Split';
    }
    return { ...hop, label, stopReason };
  });
}

// ── reconciliation ─────────────────────────────────────────
const percentText = ratio => `${(ratio * 100).toFixed(ratio * 100 >= 10 ? 0 : 1)}%`;

export function reconcileExit({ sentUnits, sentDecimals, sentToken, apiSent, apiReceived, apiReceivedToken, receivedUnits, receivedDecimals, receivedToken, solSideDeductions }) {
  const sent = toNumber(sentUnits, sentDecimals);
  const received = receivedUnits != null ? toNumber(receivedUnits, receivedDecimals) : null;
  const api = apiReceived != null && apiReceived !== '' ? Number(apiReceived) : null;
  const sameAsset = !!receivedToken && !!sentToken && String(receivedToken).toUpperCase() === String(sentToken).toUpperCase();
  const reconciliation = {
    sentUnits: String(sentUnits ?? ''),
    sentDecimals: Number(sentDecimals) || 0,
    sentToken: sentToken ?? '',
    sentText: tokenText(sentUnits, sentDecimals, sentToken),
    apiSent: apiSent ?? '',
    apiReceived: apiReceived ?? '',
    apiReceivedToken: apiReceivedToken ?? '',
    receivedUnits: receivedUnits != null ? String(receivedUnits) : '',
    receivedDecimals: receivedDecimals ?? null,
    receivedToken: receivedToken ?? '',
    receivedText: receivedUnits != null ? tokenText(receivedUnits, receivedDecimals, receivedToken) : '',
    sameAsset,
    solSideDeductions: solSideDeductions ?? '',
    status: '',
    note: '',
  };
  if (received != null && sameAsset) {
    const delta = sent - received;
    const decimals = Number(sentDecimals) || 0;
    reconciliation.feeDelta = delta;
    reconciliation.feeDeltaText = `${delta >= 0 ? '' : '-'}${tokenText(String(Math.round(Math.abs(delta) * 10 ** decimals)), decimals, sentToken)}`;
    reconciliation.feePercent = sent > 0 ? percentText(delta / sent) : '';
  } else if (received != null && sent > 0) {
    reconciliation.impliedRate = received / sent;
    reconciliation.impliedRateText = `${(received / sent).toLocaleString('en-US', { maximumSignificantDigits: 6 })} ${receivedToken ?? ''} per ${sentToken ?? ''}`.trim();
  }
  if (received != null && api != null && api > 0 && Math.abs(api - received) / api > 0.01) {
    const decimals = Number(receivedDecimals) || 0;
    reconciliation.status = 'mismatch';
    reconciliation.note = `Bridge reported ${tokenText(String(Math.round(api * 10 ** decimals)), decimals, apiReceivedToken || receivedToken)}, the destination transfer shows ${reconciliation.receivedText}.`;
  }
  return reconciliation;
}

// Batch rate = median of inflow / sent over candidate matches, then a 5% band,
// then greedy assignment by smallest time gap. Each inflow is used once.
export function matchInflows(exits, inflows) {
  const candidates = [];
  for (const exit of exits) {
    for (const inflow of inflows) {
      if (!exit.amount || !inflow.amount) continue;
      if (inflow.time < exit.time || inflow.time > exit.time + 120) continue;
      candidates.push({ exit, inflow, gap: inflow.time - exit.time, ratio: inflow.amount / exit.amount });
    }
  }
  if (!candidates.length) return new Map();
  const ratios = candidates.map(candidate => candidate.ratio).sort((a, b) => a - b);
  const rate = ratios[Math.floor(ratios.length / 2)];
  if (!rate) return new Map();
  const accepted = candidates
    .filter(candidate => Math.abs(candidate.ratio - rate) / rate <= 0.05)
    .sort((a, b) => a.gap - b.gap);
  const matched = new Map();
  const used = new Set();
  for (const candidate of accepted) {
    const inflowKey = `${candidate.inflow.hash}:${candidate.inflow.token}:${candidate.inflow.amount}`;
    if (matched.has(candidate.exit.key) || used.has(inflowKey)) continue;
    matched.set(candidate.exit.key, candidate.inflow);
    used.add(inflowKey);
  }
  return matched;
}

export function groupReconciliation(exits) {
  const sent = exits.reduce((sum, exit) => sum + (exit.reconciliation?.sameAsset ? toNumber(exit.reconciliation.sentUnits, exit.reconciliation.sentDecimals) : 0), 0);
  const received = exits.reduce((sum, exit) => sum + (exit.receivedUnits ? toNumber(exit.receivedUnits, exit.receivedDecimals) : 0), 0);
  const matched = exits.filter(exit => exit.receivedUnits).length;
  return {
    count: exits.length,
    matched,
    unmatched: exits.filter(exit => !exit.receivedUnits).map(exit => exit.key),
    sent,
    received,
    token: exits.find(exit => exit.receivedToken)?.receivedToken ?? '',
  };
}

export { verifiedToken };