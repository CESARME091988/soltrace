const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function newReference() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let number = bytes.reduce((n, byte) => n * 256n + BigInt(byte), 0n), text = '';
  while (number) { text = alphabet[Number(number % 58n)] + text; number /= 58n; }
  const first = bytes.findIndex(byte => byte !== 0);
  return '1'.repeat(first < 0 ? bytes.length : first) + text;
}
function transferAmount(data) {
  if (typeof data !== 'string' || data.length > 18) return null;
  let number = 0n;
  for (const letter of data) {
    const digit = alphabet.indexOf(letter);
    if (digit < 0) return null;
    number = number * 58n + BigInt(digit);
  }
  const bytes = [];
  for (let n = number; n; n >>= 8n) bytes.unshift(Number(n & 255n));
  for (const char of data) { if (char !== '1') break; bytes.unshift(0); }
  if (bytes.length !== 12) return null;
  const view = new DataView(Uint8Array.from(bytes).buffer);
  return view.getUint32(0, true) === 2 ? view.getBigUint64(4, true) : null;
}
export function paymentProof(tx, payment, signature) {
  const msg = tx?.transaction?.message;
  if (!msg || !tx.meta || tx.meta.err !== null || tx.transaction.signatures?.[0] !== signature || !Number.isInteger(tx.blockTime)) return false;
  const time = tx.blockTime * 1000;
  if (time < Math.floor(Date.parse(payment.created_date) / 1000) * 1000 || time > Date.parse(payment.expires_at)) return false;
  const keys = [...msg.accountKeys, ...(tx.meta.loadedAddresses?.writable ?? []), ...(tx.meta.loadedAddresses?.readonly ?? [])];
  const transfers = msg.instructions.filter(i => keys[i.programIdIndex] === '11111111111111111111111111111111' && transferAmount(i.data) !== null);
  if (transfers.length !== 1) return false;
  const instruction = transfers[0];
  if (instruction.accounts.length !== 3) return false;
  const [sender, recipient, ref] = instruction.accounts;
  if (sender >= msg.header.numRequiredSignatures || keys[sender] === payment.recipient || keys[recipient] !== payment.recipient || keys[ref] !== payment.reference) return false;
  const delta = transferAmount(instruction.data) - BigInt(payment.lamports);
  return delta >= -1000n && delta <= 1000n ? 'valid' : 'amount_out_of_tolerance';
}