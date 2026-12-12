// Destination lookups for bridge exits, called server-side only. Each lookup is
// bounded (6s, three in flight per provider, one retry on 429) and only ever
// receives a public transaction signature. A blocked API means "details
// unavailable", never a failed trace.
import { toChecksumAddress } from '@/lib/keccak';
import { chainIdFor, shortAddress, EVM_CHAINS, explorerTxUrl } from '@/lib/cross-chain-config';
import { secrets } from 'base44:runtime';

const TIMEOUT = 6000;
const MAX_IN_FLIGHT = 3;

const inFlight = new Map();

function withLimit(provider, task) {
  const current = inFlight.get(provider) ?? { active: 0, queue: [] };
  inFlight.set(provider, current);
  return new Promise((resolve, reject) => {
    const run = async () => {
      current.active += 1;
      try {
        resolve(await task());
      } catch (error) {
        reject(error);
      } finally {
        current.active -= 1;
        const next = current.queue.shift();
        if (next) next();
      }
    };
    if (current.active < MAX_IN_FLIGHT) run();
    else current.queue.push(run);
  });
}

async function getJson(url, headers = {}, attempt = 0) {
  try {
    const response = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(TIMEOUT) });
    if (response.status === 429 && attempt < 1) {
      await new Promise(resolve => setTimeout(resolve, 900));
      return getJson(url, headers, attempt + 1);
    }
    if (!response.ok) return { status: response.status, json: null };
    return { status: response.status, json: await response.json() };
  } catch {
    return { status: 0, json: null };
  }
}

export function evmAddress(value) {
  const raw = String(value ?? '').trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(raw)) return toChecksumAddress(raw);
  if (/^0x[0-9a-fA-F]{64}$/.test(raw)) return toChecksumAddress(`0x${raw.slice(-40)}`);
  return '';
}

const MAYAN_WORMHOLE_CHAINS = { 2: 'Ethereum', 23: 'Arbitrum One', 30: 'Base' };
const CCTP_DOMAINS = { 0: 'Ethereum', 3: 'Arbitrum One', 6: 'Base' };
const WORMHOLE_CHAINS = { 2: 'Ethereum', 23: 'Arbitrum One', 30: 'Base' };

const shape = ({ chainName, address, receivedAmount, receivedToken, apiSent, apiReceived, apiReceivedToken, destTxHash, status, method, confidence, note }) => {
  const chainId = chainIdFor(chainName);
  const checksummed = evmAddress(address);
  return {
    destChainName: chainName ?? '',
    destChainId: chainId,
    destAddress: checksummed,
    destAddressShort: checksummed ? shortAddress(checksummed) : '',
    destTxHash: destTxHash ?? '',
    destTxUrl: chainId && destTxHash ? explorerTxUrl(chainId, destTxHash) : '',
    receivedAmount: receivedAmount != null ? String(receivedAmount) : '',
    receivedToken: receivedToken ?? '',
    apiSent: apiSent != null ? String(apiSent) : '',
    apiReceived: apiReceived != null ? String(apiReceived) : '',
    apiReceivedToken: apiReceivedToken ?? '',
    status: status ?? '',
    resolution: { method, confidence, note: note ?? '' },
  };
};

const unavailable = (note, confidence = 'unavailable') => ({ resolution: { method: 'lookup', confidence, note } });

async function mayan(signature) {
  return withLimit('mayan', async () => {
    const { status, json } = await getJson(`https://explorer-api.mayan.finance/v3/swap/trx/${encodeURIComponent(signature)}`);
    if (status !== 200 || !json) return unavailable('Mayan explorer did not return this transfer.');
    if (json.sourceTxHash && json.sourceTxHash !== signature) return unavailable('Mayan reported a different source transaction.');
    const clientStatus = String(json.clientStatus ?? json.status ?? '').toUpperCase();
    if (clientStatus === 'REFUNDED') {
      return { ...shape({ chainName: MAYAN_WORMHOLE_CHAINS[json.destChain] ?? '', address: json.destAddress, status: 'refunded', method: 'mayan', confidence: 'resolved', note: 'Refunded on the source chain.' }), refunded: true };
    }
    const chainName = MAYAN_WORMHOLE_CHAINS[json.destChain] ?? '';
    return shape({
      chainName,
      address: json.destAddress,
      receivedAmount: json.toAmount,
      receivedToken: json.toTokenSymbol,
      apiSent: json.fromAmount,
      apiReceived: json.toAmount,
      apiReceivedToken: json.toTokenSymbol,
      destTxHash: json.fulfillTxHash,
      status: String(json.clientStatus ?? json.status ?? ''),
      method: 'mayan',
      confidence: chainName ? 'resolved' : 'unavailable',
      note: chainName ? 'Reported by the Mayan explorer.' : 'Destination chain has no EVM follow-up.',
    });
  });
}

async function wormhole(signature) {
  return withLimit('wormhole', async () => {
    const { status, json } = await getJson(`https://api.wormholescan.io/api/v1/operations?txHash=${encodeURIComponent(signature)}`);
    if (status !== 200 || !json) return unavailable('Wormholescan did not return this transfer.');
    const operations = Array.isArray(json.operations) ? json.operations : [];
    if (!operations.length) return unavailable('No Wormholescan operation for this transfer.');
    const operation = operations.find(item => item?.sourceChain?.transaction?.txHash === signature) ?? operations[0];
    const properties = operation.content?.standarizedProperties ?? operation.content?.standardizedProperties ?? {};
    const chainName = WORMHOLE_CHAINS[Number(properties.toChain)] ?? '';
    return shape({
      chainName,
      address: properties.toAddress ?? operation.content?.payload?.toAddress,
      receivedAmount: operation.data?.tokenAmount,
      receivedToken: operation.data?.symbol,
      apiReceived: operation.data?.tokenAmount,
      apiReceivedToken: operation.data?.symbol,
      destTxHash: operation.targetChain?.transaction?.txHash,
      status: operation.status,
      method: 'wormhole',
      confidence: chainName ? 'resolved' : 'unavailable',
      note: chainName ? 'Reported by Wormholescan.' : 'Destination chain has no EVM follow-up.',
    });
  });
}

async function cctp(signature) {
  return withLimit('cctp', async () => {
    const { status, json } = await getJson(`https://iris-api.circle.com/v2/messages/5?transactionHash=${encodeURIComponent(signature)}`);
    if (status === 404) return unavailable('Circle has no message for this transfer yet.');
    if (status !== 200 || !json) return unavailable('Circle attestation API did not answer.');
    const message = Array.isArray(json.messages) ? json.messages[0] : null;
    const decoded = message?.decodedMessage;
    const body = decoded?.decodedMessageBody;
    if (!decoded || !body) return unavailable('Circle message is still pending.', 'unavailable');
    const chainName = CCTP_DOMAINS[Number(decoded.destinationDomain)] ?? '';
    const pending = message.status === 'pending_confirmations';
    return shape({
      chainName,
      address: body.mintRecipient,
      receivedAmount: body.amount ? (Number(body.amount) / 1e6).toString() : '',
      receivedToken: 'USDC',
      apiReceived: body.amount ? (Number(body.amount) / 1e6).toString() : '',
      apiReceivedToken: 'USDC',
      destTxHash: message.destinationMintTxHash ?? message.forwardTxHash,
      status: pending ? 'pending' : message.status,
      method: 'cctp',
      confidence: pending || !chainName ? 'unavailable' : 'resolved',
      note: chainName ? 'Mint recipient reported by Circle.' : 'Destination domain has no EVM follow-up.',
    });
  });
}

async function debridge(signature, order) {
  return withLimit('debridge', async () => {
    const fromOrder = order?.receiver
      ? shape({
        chainName: order.chainName,
        address: order.receiver,
        apiReceived: order.takeAmount && order.takeMeta ? Number(order.takeAmount) / 10 ** order.takeMeta.decimals : '',
        apiReceivedToken: order.takeMeta?.symbol ?? '',
        method: 'debridge_order',
        confidence: 'resolved',
        note: 'Destination decoded from the deBridge order on Solana.',
      })
      : null;
    const { status, json } = await getJson(`https://stats-api.dln.trade/api/Orders/creationTxHash/${encodeURIComponent(signature)}`);
    const record = json?.orders?.[0] ?? json?.[0] ?? json?.order ?? null;
    if (status !== 200 || !record) return fromOrder ?? unavailable('deBridge DLN has no order for this transfer.');
    const chainName = record.dstChainName ?? record.destinationChainName ?? fromOrder?.destChainName ?? '';
    const address = record.receiverDst ?? record.receiver ?? record.dstReceiver ?? fromOrder?.destAddress ?? '';
    const txHash = record.fulfillTransactionHash ?? record.dstTransactionHash ?? record.fulfillTxHash ?? '';
    return shape({
      chainName,
      address,
      receivedAmount: record.takeAmount ?? fromOrder?.apiReceived,
      receivedToken: record.takeTokenSymbol ?? fromOrder?.apiReceivedToken,
      apiReceived: record.takeAmount ?? fromOrder?.apiReceived,
      apiReceivedToken: record.takeTokenSymbol ?? fromOrder?.apiReceivedToken,
      destTxHash: txHash,
      status: record.status ?? '',
      method: 'debridge_dln',
      confidence: chainName && address ? 'resolved' : 'unavailable',
      note: chainName ? 'Reported by the deBridge DLN stats API.' : 'No destination in the DLN response.',
    });
  });
}

// Relay publishes no keyless lookup. Tier 1 only runs when a key is configured;
// tiers 2 and 3 are decided in the app from the wallet's own inflows.
async function relay(signature) {
  const key = secrets.get('RELAY_API_KEY');
  if (!key) return null;
  return withLimit('relay', async () => {
    const { status, json } = await getJson(`https://api.relay.link/requests/v3?hash=${encodeURIComponent(signature)}`, { 'x-api-key': key });
    if (status !== 200 || !json) return null;
    const request = json?.requests?.[0] ?? (Array.isArray(json?.data) ? json.data[0] : json?.data) ?? (Array.isArray(json) ? json[0] : null);
    if (!request) return null;
    const data = request.data ?? request;
    const chainName = EVM_CHAINS[Number(data.destinationChainId ?? data.toChainId)]?.name ?? '';
    const address = data.recipient ?? data.to ?? '';
    const txHash = data.outTxs?.[0]?.hash ?? request.outTxs?.[0]?.hash ?? data.txHashes?.[0] ?? '';
    if (!chainName || !address) return null;
    return shape({
      chainName,
      address,
      receivedAmount: data.amountOutFormatted ?? '',
      receivedToken: data.currencyOut?.currency?.symbol ?? '',
      destTxHash: txHash,
      status: data.status ?? '',
      method: 'relay_api',
      confidence: 'resolved',
      note: 'Reported by the Relay requests API.',
    });
  });
}

export async function resolveDestination(exit) {
  const { bridge, signature, order } = exit;
  try {
    if (bridge === 'mayan') return await mayan(signature);
    if (bridge === 'wormhole') return await wormhole(signature);
    if (bridge === 'cctp') return await cctp(signature);
    if (bridge === 'debridge') return await debridge(signature, order);
    if (bridge === 'relay') return (await relay(signature)) ?? { relay: true };
  } catch {
    return unavailable('The destination lookup failed.');
  }
  return unavailable('No destination lookup exists for this bridge.');
}