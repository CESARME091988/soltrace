// Public bridge lookup APIs, called server-side so keys and CORS never matter.
// Every lookup is bounded and failure-tolerant: a hop is already detected by
// the time it gets here, so a blocked API only means "details unavailable".
import { chainName } from '@/lib/bridges';
import { formatUnits } from '@/components/Amount';

const TIMEOUT = 6000;
export const RESOLVED_TTL = 7 * 86400000;
export const SHORT_TTL = 15 * 60000;

async function getJson(url, attempt = 0) {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (response.status === 429 && attempt < 1) {
      await new Promise(resolve => setTimeout(resolve, 800));
      return getJson(url, attempt + 1);
    }
    if (!response.ok) return { status: response.status, json: null };
    return { status: response.status, json: await response.json() };
  } catch {
    return { status: 0, json: null };
  }
}

const unresolved = (status = 'unavailable', payload = {}) => ({ status, payload: { enrichment: status, ...payload } });

async function wormhole(signature) {
  const { status, json } = await getJson(`https://api.wormholescan.io/api/v1/operations?txHash=${encodeURIComponent(signature)}`);
  if (status !== 200 || !json) return unresolved();
  const operations = Array.isArray(json.operations) ? json.operations : [];
  const operation = operations.find(item =>
    item?.sourceChain?.transaction?.txHash === signature || item?.targetChain?.transaction?.txHash === signature);
  if (!operation) return unresolved();
  const properties = operation.content?.standarizedProperties ?? operation.content?.standardizedProperties ?? {};
  const amount = operation.data?.tokenAmount;
  const symbol = operation.data?.symbol;
  return {
    status: 'resolved',
    payload: {
      enrichment: 'resolved',
      sourceChain: chainName('wormhole', properties.fromChain),
      destChain: chainName('wormhole', properties.toChain),
      sourceAddress: operation.sourceChain?.from ?? '',
      // The tx on the other chain: for an inbound transfer that is the sender's
      // transaction, and the queried signature is the Solana side.
      sourceTxHash: operation.sourceChain?.transaction?.txHash && operation.sourceChain.transaction.txHash !== signature
        ? operation.sourceChain.transaction.txHash
        : '',
      destAddress: properties.toAddress ?? operation.content?.payload?.toAddress ?? '',
      receivedFormatted: amount ? `${amount} ${symbol ?? ''}`.trim() : '',
      receivedAmount: amount != null ? String(amount) : '',
      receivedToken: symbol ?? '',
      status: operation.status ?? '',
    },
  };
}

async function mayan(signature) {
  const { status, json } = await getJson(`https://explorer-api.mayan.finance/v3/swap/trx/${encodeURIComponent(signature)}`);
  if (status !== 200 || !json) return unresolved();
  const refunded = String(json.clientStatus ?? '').toUpperCase() === 'REFUNDED';
  return {
    status: 'resolved',
    payload: {
      enrichment: 'resolved',
      sourceChain: chainName('mayan', json.sourceChain),
      destChain: chainName('mayan', json.destChain),
      sourceAddress: json.sourceAddress ?? '',
      sourceTxHash: json.sourceTxHash ?? '',
      destAddress: json.destAddress ?? '',
      receivedFormatted: json.toAmount != null && json.toTokenSymbol ? `${json.toAmount} ${json.toTokenSymbol}` : '',
      receivedAmount: json.toAmount != null ? String(json.toAmount) : '',
      receivedToken: json.toTokenSymbol ?? '',
      destTxHash: json.fulfillTxHash ?? '',
      status: refunded ? 'refunded on source chain' : String(json.clientStatus ?? ''),
    },
  };
}

async function cctp(signature) {
  const { status, json } = await getJson(`https://iris-api.circle.com/v2/messages/5?transactionHash=${encodeURIComponent(signature)}`);
  if (status !== 200 || !json) return unresolved();
  const message = Array.isArray(json.messages) ? json.messages[0] : null;
  const decoded = message?.decodedMessage;
  const body = decoded?.decodedMessageBody;
  if (!decoded || !body) return unresolved('pending');
  if (message.status === 'pending_confirmations') {
    return unresolved('pending', { destChain: chainName('cctp', decoded.destinationDomain) });
  }
  const amount = String(body.amount ?? '');
  return {
    status: 'resolved',
    payload: {
      enrichment: 'resolved',
      sourceChain: chainName('cctp', decoded.sourceDomain),
      destChain: chainName('cctp', decoded.destinationDomain),
      destAddress: body.mintRecipient ?? '',
      receivedFormatted: /^\d{1,78}$/.test(amount) ? `${formatUnits(amount, 6)} USDC` : '',
      receivedAmount: amount,
      receivedToken: 'USDC',
      destTxHash: message.destinationMintTxHash ?? message.forwardTxHash ?? '',
      status: message.status ?? '',
    },
  };
}

export async function resolveLookup({ bridge, signature }) {
  try {
    if (bridge === 'wormhole') return await wormhole(signature);
    if (bridge === 'mayan') return await mayan(signature);
    if (bridge === 'cctp') return await cctp(signature);
  } catch {
    return unresolved();
  }
  // Relay publishes no keyless request API: on-chain detail plus the explorer.
  return unresolved();
}