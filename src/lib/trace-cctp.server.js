const circlePrograms = new Set([
  'CCTPmbSD7gX1bxKPAmg77w8oFzNFpaQiQUWD43TKaecd',
  'CCTPiPYPc6AsJuwueEnWgSgucamXDZwBd53dQ11YiKX3',
  'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC',
  'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe',
]);
const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const usdcHex = '0xc6fa7af3bedbad3a3d65f36aabc97431b1bbe4c2d2f6e0e47ca60203452f5d61';

export function includesCircleProgram(instructions) {
  return (instructions ?? []).some(i => circlePrograms.has(i.programId) || (i.innerInstructions ?? []).some(inner => circlePrograms.has(inner.programId)));
}

export async function readCircleMovements(signature) {
  const url = new URL('https://iris-api.circle.com/v2/messages/5');
  url.searchParams.set('transactionHash', signature);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (response.status === 404) return { movements: [] };
  if (response.status === 429) return { error: 'Circle has rate limited this lookup. Try again in a minute.' };
  if (!response.ok) return { error: 'Circle could not load this transfer. Try again later.' };
  const { messages, sourceTxHash } = await response.json();
  if (!Array.isArray(messages) || (sourceTxHash && sourceTxHash !== signature)) return { error: 'Circle returned an unexpected response.' };
  const movements = messages.flatMap(message => {
    const decoded = message?.decodedMessage;
    const body = decoded?.decodedMessageBody;
    const domain = String(decoded?.destinationDomain ?? '');
    if (String(decoded?.sourceDomain) !== '5' || !/^\d{1,5}$/.test(domain) || domain === '5') return [];
    if ((body?.burnToken !== usdc && String(body?.burnToken).toLowerCase() !== usdcHex) || !/^\d{1,78}$/.test(body?.amount ?? '')) return [];
    const fields = /^[a-zA-Z0-9:_-]{1,128}$/;
    return [{
      domain: Number(domain), amount: String(body.amount), signed: message.status === 'complete',
      pending: message.status === 'pending_confirmations',
      recipient: fields.test(body.mintRecipient ?? '') ? body.mintRecipient : null,
      mintTx: fields.test(message.destinationMintTxHash ?? '') ? message.destinationMintTxHash : null,
    }];
  });
  return { movements };
}