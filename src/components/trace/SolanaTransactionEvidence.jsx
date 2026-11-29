import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import Amount from '@/components/Amount';
import { exchangeWallet } from '@/lib/exchange-wallets';
import { getSolanaTransaction } from '@/lib/solana-transaction';
import { utc } from '@/lib/trace-model';

function transactionAccounts(record) {
  const message = record.transaction.message;
  const accounts = new Map();
  const instructions = [...message.instructions, ...(record.meta?.innerInstructions ?? []).flatMap(group => group.instructions)];
  const programs = new Set(instructions.map(i => i.programId));
  const add = (address, role) => {
    if (!address) return;
    if (!accounts.has(address)) accounts.set(address, new Set());
    accounts.get(address).add(role);
  };
  message.accountKeys.forEach(({ pubkey, signer, writable }, index) => {
    add(pubkey, index === 0 ? 'Fee payer' : programs.has(pubkey) ? 'Program' : writable ? 'Writable account' : 'Read-only account');
    if (signer) add(pubkey, 'Signer');
  });
  for (const i of instructions) {
    add(i.programId, 'Program');
    if (i.parsed?.type?.startsWith('transfer')) {
      add(i.parsed.info?.source, 'Sender account');
      add(i.parsed.info?.destination, 'Recipient account');
    }
  }
  for (const balance of [...(record.meta?.preTokenBalances ?? []), ...(record.meta?.postTokenBalances ?? [])]) add(balance.owner, 'Token account owner');
  return accounts;
}

export default function SolanaTransactionEvidence({ signature, snapshot }) {
  const load = useServerFn(getSolanaTransaction);
  const query = useQuery({ queryKey: ['solana-transaction', signature], queryFn: () => load({ data: { signature } }), enabled: !snapshot, staleTime: Infinity, retry: false });
  const record = snapshot ?? query.data;
  const accounts = record ? transactionAccounts(record) : null;
  return <section className="mt-3 min-w-0 space-y-3 rounded-md border bg-card p-3 text-sm" aria-label="Solana transaction details">
    <h3 className="font-semibold">Transaction details</h3>
    <p className="break-all font-mono text-xs">{signature}</p>
    <a className="inline-block text-primary underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">Open transaction on Solscan ↗</a>
    {!snapshot && query.isPending && <p role="status">Loading finalized transaction…</p>}
    {!record && query.isError && <p role="alert">Could not load transaction details. <button className="text-primary underline" type="button" onClick={() => query.refetch()}>Retry</button> or open Solscan.</p>}
    {!record && query.isSuccess && <p>No finalized record was returned. Check the signature on Solscan.</p>}
    {record && <>
      <p className="font-mono text-xs">{utc(record.blockTime)} · Slot {record.slot} · {record.meta ? (record.meta.err ? 'Failed' : 'Succeeded') : 'Status unavailable'}{record.meta?.fee != null && <> · Fee <Amount units={record.meta.fee} /></>}</p>
      <h4 className="font-semibold">Involved wallets and accounts ({accounts.size})</h4>
      <ul className="space-y-2">{[...accounts].map(([address, roles]) => <li key={address} className="min-w-0 border-t pt-2"><p className="text-xs text-muted-foreground">{[exchangeWallet(address)?.name, ...roles].filter(Boolean).join(' · ')}</p><a className="break-all font-mono text-xs text-primary underline" href={`https://solscan.io/account/${address}`} target="_blank" rel="noreferrer">{address} ↗</a></li>)}</ul>
      <details><summary className="cursor-pointer text-primary">{snapshot ? 'Verified instruction' : 'Instructions, balances, and logs'}</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded border p-2 text-xs">{JSON.stringify(snapshot ? record.transaction.message.instructions : record, null, 2)}</pre></details>
    </>}
  </section>;
}