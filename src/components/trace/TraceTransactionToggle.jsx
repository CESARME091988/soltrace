import { useState } from 'react';
import SolanaTransactionEvidence from '@/components/trace/SolanaTransactionEvidence';
import { short } from '@/lib/trace-model';

export default function TraceTransactionToggle({ signature }) {
  const [open, setOpen] = useState(false);
  return <details className="mt-1" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm text-primary">Inspect transaction <span className="font-mono">{short(signature)}</span></summary>
    {open && <SolanaTransactionEvidence signature={signature} />}
  </details>;
}