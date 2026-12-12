// Orchestrates the bridge exit follow-up: one destination lookup per bridge
// signature (cached), one wallet job per (chainId, address), then the
// reconciliation merged back onto every exit in that group.
import { crossChain, evmDestination, chainIdFor } from '@/lib/cross-chain-config';
import { resolveDestination } from '@/lib/cross-chain-resolve.server';
import { buildWallet } from '@/lib/cross-chain-wallet.server';
import { groupReconciliation } from '@/lib/cross-chain-analysis';

const RESOLVED_TTL = 7 * 86400000;
const SHORT_TTL = 15 * 60000;
const MAX_WALLETS = 5;

const exitStore = context => context.getBase44().asServiceRole.entities.CrossChainBridgeExit;

// Resolved 7 days, pending or unavailable 15 minutes, keyed by bridge + signature.
async function readCachedExit(context, bridge, signature) {
  try {
    const page = await exitStore(context).filter({ bridge, signature }, { limit: 1 });
    const row = page.items?.[0];
    if (!row || Date.parse(row.expires_at) <= Date.now()) return null;
    return row.payload ?? null;
  } catch {
    return null;
  }
}

async function writeCachedExit(context, bridge, signature, resolved, record) {
  const ttl = record.resolution.confidence === 'resolved' ? RESOLVED_TTL : SHORT_TTL;
  const payload = {
    bridge,
    signature,
    ...(record.dest?.chainId ? { dest_chain_id: record.dest.chainId } : {}),
    dest_chain_name: record.destChainName,
    dest_address: record.destAddress,
    dest_tx_hash: record.destTxHash,
    received_amount: record.receivedAmount,
    received_token: record.receivedToken,
    status: record.status,
    resolution_method: record.resolution.method,
    resolution_confidence: record.resolution.confidence,
    resolution_note: record.resolution.note,
    group_key: record.groupKey,
    payload: resolved ?? {},
    expires_at: new Date(Date.now() + ttl).toISOString(),
  };
  try {
    const store = exitStore(context);
    const page = await store.filter({ bridge, signature }, { limit: 1 });
    const row = page.items?.[0];
    if (row?.id) await store.update(row.id, payload);
    else await store.create(payload);
  } catch {
    // The cache is an optimisation; the exit still renders.
  }
}

export async function resolveExits(context, exits, { reference = [] } = {}) {
  const rows = {};
  const wallets = {};
  const groups = new Map();

  for (const exit of exits) {
    let resolved = await readCachedExit(context, exit.bridge, exit.signature);
    const cached = !!resolved;
    if (!resolved) resolved = await resolveDestination(exit);
    if (resolved?.refunded) {
      rows[exit.key] = { ...emptyExit(), status: 'refunded', resolution: { method: resolved.resolution?.method ?? 'mayan', confidence: 'resolved', note: 'Refunded on the source chain.' } };
      continue;
    }

    // A pasted destination is only a hint: it becomes the wallet to inspect.
    const hinted = exit.hint ? evmDestination(exit.hintChain || resolved?.destChainName || exit.destChain, exit.hint) : null;
    const chainName = hinted?.chainName || resolved?.destChainName || exit.destChain || '';
    const address = hinted?.address || resolved?.destAddress || exit.destAddress || '';
    const dest = evmDestination(chainName, address);
    const relay = resolved?.relay || exit.bridge === 'relay';

    const record = {
      ...emptyExit(),
      dest: dest && dest.address
        ? { chainId: dest.chainId, chainName: dest.chainName, address: dest.address, addressShort: dest.addressShort, isContract: null }
        : null,
      destChainName: dest?.chainName || chainName,
      destAddress: dest?.address || '',
      destTxHash: resolved?.destTxHash ?? '',
      destTxUrl: resolved?.destTxUrl ?? '',
      status: resolved?.status ?? '',
      receivedAmount: resolved?.receivedAmount ?? '',
      receivedToken: resolved?.receivedToken ?? '',
      resolution: resolved?.resolution ?? { method: 'lookup', confidence: 'unavailable', note: '' },
      relay: !!relay,
      fallback: relay && (!dest || !dest.address) ? 'Bridge transfer detected via Relay. Destination details unavailable.' : '',
      groupKey: dest?.address ? `${exit.bridge}:${dest.chainId}:${dest.address}` : '',
    };
    if (hinted?.address) {
      record.resolution = { method: 'user_hint', confidence: 'unverified', note: 'Destination address pasted by the investigator. Verified against the wallet inflows below.' };
    }
    rows[exit.key] = record;
    // Only a fresh, hint-free lookup is cached: a pasted address must never
    // become the shared answer for this signature.
    if (!cached && !exit.hint) await writeCachedExit(context, exit.bridge, exit.signature, resolved, record);
    if (record.dest) {
      const walletKey = `${record.dest.chainId}:${record.dest.address}`;
      if (!groups.has(walletKey)) groups.set(walletKey, { chainId: record.dest.chainId, address: record.dest.address, exits: [] });
      groups.get(walletKey).exits.push(exit);
    }
  }

  let built = 0;
  for (const [walletKey, group] of groups) {
    if (built >= MAX_WALLETS) {
      wallets[walletKey] = { deferred: true, chainId: group.chainId, address: group.address };
      continue;
    }
    built += 1;
    const firstInflow = Math.min(...group.exits.map(exit => Number(exit.time) || 0).filter(Boolean));
    const wallet = await buildWallet(context, {
      chainId: group.chainId,
      address: group.address,
      firstInflow: Number.isFinite(firstInflow) ? firstInflow : 0,
      reference,
      exits: group.exits,
    });
    if (!wallet) {
      wallets[walletKey] = { failed: true, chainId: group.chainId, address: group.address };
      continue;
    }
    wallets[walletKey] = wallet;
    for (const item of wallet.reconciliation) {
      const row = rows[item.key];
      if (!row) continue;
      row.reconciliation = item.reconciliation;
      row.receivedUnits = item.received?.units ?? '';
      row.receivedDecimals = item.received?.decimals ?? null;
      row.receivedToken = item.received?.token ?? '';
      row.receivedTxHash = item.received?.hash ?? '';
      row.receivedTime = item.received?.time ?? '';
      if (item.received) {
        row.receivedAmount = item.reconciliation.receivedText;
        row.receivedToken = item.reconciliation.receivedToken;
      }
      // A pasted address that the wallet's own inflows confirm is "likely".
      if (row.resolution.method === 'user_hint') {
        row.resolution = item.received
          ? { method: 'user_hint_verified', confidence: 'likely', note: 'A matching inflow reached this address within two minutes of the bridge transfer.' }
          : { method: 'user_hint', confidence: 'unverified', note: 'No matching inflow reached this address yet.' };
      }
      if (row.resolution.confidence === 'unavailable' && item.received) {
        row.resolution = { method: 'inflow_match', confidence: 'likely', note: 'A matching inflow reached this address within two minutes of the bridge transfer.' };
      }
      row.reconciled = true;
    }
    const relayExits = group.exits.filter(exit => rows[exit.key]?.relay);
    if (relayExits.length) {
      const verified = relayExits.filter(exit => rows[exit.key]?.receivedUnits).length;
      for (const exit of relayExits) {
        const row = rows[exit.key];
        if (row.resolution.confidence === 'resolved') continue;
        if (row.resolution.method === 'user_hint_verified') {
          row.resolution = { method: 'user_hint_verified', confidence: 'likely', note: 'A matching inflow reached this address within two minutes of the bridge transfer.' };
        } else if (verified / relayExits.length >= 0.9) {
          row.resolution = { method: 'user_hint_verified', confidence: 'likely', note: 'At least 90% of this wallet\'s Relay exits match an inflow to this address.' };
        } else if (crossChain.relayInference && row.receivedUnits) {
          row.resolution = { method: 'inflow_inference', confidence: 'unverified', note: 'Possible destination (inferred from amounts and timing). Not confirmed by Relay.' };
        }
      }
      const groupSummary = groupReconciliation(relayExits.map(exit => ({ ...rows[exit.key], key: exit.key })));
      wallets[walletKey].relay = groupSummary;
    }
  }

  return { exits: rows, wallets };
}

const emptyExit = () => ({
  dest: null,
  destChainName: '',
  destAddress: '',
  destTxHash: '',
  destTxUrl: '',
  status: '',
  receivedAmount: '',
  receivedToken: '',
  receivedUnits: '',
  receivedDecimals: null,
  receivedTxHash: '',
  receivedTime: '',
  resolution: { method: '', confidence: 'unavailable', note: '' },
  reconciliation: null,
  groupKey: '',
  relay: false,
  fallback: '',
});

export { chainIdFor };