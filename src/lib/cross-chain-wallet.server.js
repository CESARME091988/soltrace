// Builds one EVM destination wallet: live balances from JSON-RPC, activity from
// the indexer, the poison filter applied before anything is counted, then the
// outbound hops and the exit reconciliation.
import { EVM_CHAINS, shortAddress, explorerAddressUrl, verifiedToken, isInfrastructure, infrastructureLabel } from '@/lib/cross-chain-config';
import { readBalances, readHistory, verifyAllowlist, rpc } from '@/lib/cross-chain-evm.server';
import { filterEvmActivity, classifyHops, matchInflows, reconcileExit, toNumber, toBig, tokenText } from '@/lib/cross-chain-analysis';

const DAY = 86400;
const MAX_HOPS = 25;
const lower = value => String(value ?? '').toLowerCase();

export async function invalidateWalletCache(context, chainId, address) {
  try {
    const store = context.getBase44().asServiceRole.entities.CrossChainCache;
    const keys = [`bal:${chainId}:${lower(address)}`, `tx:${chainId}:${lower(address)}`];
    await store.deleteMany({ cache_key: { $in: keys } });
  } catch {
    // Nothing cached is fine.
  }
}

function inflowList(filtered, address, chainId) {
  const self = lower(address);
  const inflows = [];
  for (const tx of filtered.transactions) {
    if (tx.to !== self || toBig(tx.value) <= 0n) continue;
    inflows.push({ time: tx.time, amount: toNumber(tx.value, 18), units: String(tx.value), decimals: 18, token: 'ETH', hash: tx.hash, from: tx.from, kind: 'native' });
  }
  for (const trace of filtered.internal) {
    if (trace.to !== self || toBig(trace.value) <= 0n) continue;
    inflows.push({ time: trace.time, amount: toNumber(trace.value, 18), units: String(trace.value), decimals: 18, token: 'ETH', hash: trace.hash, from: trace.from, kind: 'internal' });
  }
  for (const transfer of filtered.tokenTransfers) {
    if (transfer.to !== self) continue;
    const meta = verifiedToken(chainId, transfer.contract);
    const symbol = meta?.symbol ?? transfer.symbol;
    const decimals = meta?.decimals ?? transfer.decimals;
    inflows.push({ time: transfer.time, amount: toNumber(transfer.amount, decimals), units: String(transfer.amount), decimals, token: symbol, hash: transfer.hash, from: transfer.from, kind: 'token' });
  }
  return inflows;
}

function outboundHops(filtered, address, since, cutoff, chainId) {
  const self = lower(address);
  const hops = [];
  for (const tx of filtered.transactions) {
    if (tx.from !== self || !tx.success) continue;
    if (toBig(tx.value) <= 0n) continue;
    if (since && tx.time < since) continue;
    if (cutoff && tx.time > cutoff) continue;
    hops.push({
      key: tx.hash,
      time: tx.time,
      from: tx.from,
      to: tx.to,
      native: toNumber(tx.value, 18),
      units: String(tx.value),
      decimals: 18,
      token: 'ETH',
      hash: tx.hash,
      kind: 'native',
    });
  }
  for (const transfer of filtered.tokenTransfers) {
    if (!transfer.signedByTraced) continue;
    const meta = verifiedToken(chainId, transfer.contract);
    if (!meta) continue;
    if (since && transfer.time < since) continue;
    if (cutoff && transfer.time > cutoff) continue;
    hops.push({
      key: `${transfer.hash}:${transfer.contract}`,
      time: transfer.time,
      from: transfer.from,
      to: transfer.to,
      native: 0,
      units: String(transfer.amount),
      decimals: meta.decimals,
      token: meta.symbol,
      hash: transfer.hash,
      kind: 'token',
    });
  }
  return hops.sort((a, b) => a.time - b.time);
}

export async function buildWallet(context, { chainId, address, firstInflow = 0, reference = [], exits = [], from = '', withinDays = 7 }) {
  const chain = EVM_CHAINS[chainId];
  if (!chain) return null;
  await verifyAllowlist(chainId);
  const since = Number(firstInflow) || 0;
  const cutoff = since ? since + withinDays * DAY : 0;
  const [balances, history] = await Promise.all([
    readBalances(context, chainId, address),
    readHistory(context, chainId, address, since),
  ]);

  const filtered = filterEvmActivity({
    address,
    chainId,
    reference,
    transactions: history.transactions ?? [],
    internal: history.internal ?? [],
    tokenTransfers: history.tokenTransfers ?? [],
  });

  const rawHops = outboundHops(filtered, address, since, cutoff, chainId);
  const recipients = [...new Set(rawHops.map(hop => hop.to))].filter(Boolean).slice(0, 5);
  const contractFlags = new Map();
  for (const recipient of recipients) {
    const code = await rpc(chainId, 'eth_getCode', [recipient, 'latest']);
    contractFlags.set(recipient, !!code && code !== '0x');
  }

  const inflows = inflowList(filtered, address, chainId);
  const exitInputs = exits.map(exit => ({ key: exit.key, time: exit.time, amount: toNumber(exit.sentUnits, exit.sentDecimals) }));
  const matches = matchInflows(exitInputs, inflows);
  const matched = [...matches.values()];
  // The drawer opens without exit inputs: a second hop shows the sweep from the
  // hop it came from, a first hop falls back to its bridge window.
  const sweep = from ? inflows.filter(inflow => lower(inflow.from) === lower(from)) : [];
  const windowInflow = since ? inflows.filter(inflow => inflow.time >= since - 600 && inflow.time <= since + 6 * 3600) : [];
  const funded = matched.length ? matched : sweep.length ? sweep : windowInflow;
  const bridgedInLabel = matched.length || sweep.length ? (sweep.length && !matched.length ? 'Received from Hop 1' : 'Bridged in') : 'Bridged in';
  const bridgedNative = matched.filter(inflow => inflow.kind !== 'token').reduce((sum, inflow) => sum + inflow.amount, 0);

  const withContracts = rawHops.map(hop => ({ ...hop, contract: contractFlags.get(hop.to) ?? false }));
  const fundedNative = funded.filter(inflow => inflow.kind !== 'token').reduce((sum, inflow) => sum + inflow.amount, 0);
  const classified = classifyHops(withContracts, {
    bridgedIn: bridgedNative || fundedNative,
    balance: balances.native == null ? 0 : toNumber(balances.native, 18),
  });
  // The newest 25 hops are shown, newest first; the rest stay counted.
  const recent = classified.slice(-MAX_HOPS);
  const hops = [...recent].reverse();

  const sentNative = classified.filter(hop => hop.kind === 'native').reduce((sum, hop) => sum + hop.native, 0);
  const sentNativeUnits = classified.filter(hop => hop.kind === 'native').reduce((sum, hop) => sum + toBig(hop.units), 0n);
  const times = [
    ...filtered.transactions.map(tx => tx.time),
    ...filtered.internal.map(trace => trace.time),
    ...filtered.tokenTransfers.map(transfer => transfer.time),
  ];
  const lastActivity = times.length ? Math.max(...times) : 0;
  const mutedByRule = filtered.muted.reduce((map, item) => {
    map[item.rule] = (map[item.rule] ?? 0) + 1;
    return map;
  }, {});

  return {
    chainId,
    chainName: chain.name,
    badge: chain.badge,
    address,
    addressShort: shortAddress(address),
    isContract: balances.isContract,
    nativeSymbol: chain.native,
    // Empty and null mean "not read": the drawer renders Unavailable for both.
    nativeBalance: balances.native == null ? '' : tokenText(balances.native, chain.nativeDecimals, chain.native),
    nativeBalanceNumber: balances.native == null ? null : toNumber(balances.native, chain.nativeDecimals),
    nonce: balances.nonce ?? null,
    rpcAvailable: !!balances.rpcAvailable,
    tokens: (balances.tokens ?? []).map(token => tokenText(token.units, token.decimals, token.symbol)),
    bridgedIn: funded.length
      ? [...new Set(funded.map(inflow => inflow.token))].map(token => {
        const total = funded.filter(inflow => inflow.token === token).reduce((sum, inflow) => sum + inflow.amount, 0);
        return `${total.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${token}`;
      }).join(' · ')
      : '',
    bridgedInLabel,
    sentOut: sentNativeUnits > 0n ? tokenText(sentNativeUnits.toString(), chain.nativeDecimals, chain.native) : '',
    lastActivity,
    hiddenTokenCount: filtered.hiddenTokenCount,
    muted: filtered.muted.slice(0, 40),
    mutedCount: filtered.muted.length,
    mutedByRule,
    notes: filtered.notes,
    hops,
    moreHops: Math.max(0, classified.length - recent.length),
    stops: [...new Set(classified.filter(hop => hop.stopReason).map(hop => hop.stopReason))],
    historyComplete: !!history.complete,
    historyAvailable: !!history.available,
    notice: history.notice ?? '',
    explorerUrl: explorerAddressUrl(chainId, address),
    updatedAt: balances.updatedAt,
    balanceCheck: history.complete && balances.native != null && matched.length && sentNative > 0
      ? `${[...new Set(matched.map(inflow => inflow.token))].map(token => `${matched.filter(inflow => inflow.token === token).reduce((sum, inflow) => sum + inflow.amount, 0).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${token}`).join(' · ')} − ${sentNative.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${chain.native} − gas ≈ ${tokenText(balances.native, chain.nativeDecimals, chain.native)}`
      : '',
    inflows: matched.map(inflow => ({ key: inflow.hash, time: inflow.time, units: inflow.units, decimals: inflow.decimals, token: inflow.token, hash: inflow.hash, kind: inflow.kind })),
    reconciliation: exits.map(exit => {
      const inflow = matches.get(exit.key);
      return {
        key: exit.key,
        reconciliation: reconcileExit({
          sentUnits: exit.sentUnits,
          sentDecimals: exit.sentDecimals,
          sentToken: exit.sentToken,
          apiSent: exit.apiSent,
          apiReceived: exit.apiReceived,
          apiReceivedToken: exit.apiReceivedToken,
          receivedUnits: inflow?.units,
          receivedDecimals: inflow?.decimals,
          receivedToken: inflow?.token,
        }),
        received: inflow ? { units: inflow.units, decimals: inflow.decimals, token: inflow.token, hash: inflow.hash, time: inflow.time } : null,
      };
    }),
    infrastructure: isInfrastructure(address) ? infrastructureLabel(address) : '',
  };
}