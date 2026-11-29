import { useMemo, useState } from 'react';
import TraceBridgeEvidence from '@/components/trace/TraceBridgeEvidence';

export default function TraceBridgePaths({ rows }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const candidates = useMemo(() => rows.filter(row => row.bridgeCandidate), [rows]);
  const offset = page * 10;
  return <div className="mt-6">
    <h3>Circle bridge paths</h3>
    <p>Check an outbound Solana USDC transfer against Circle’s Cross-Chain Transfer Protocol records.</p>
    {!candidates.length ? <p>No Circle program activity was found in the retrieved transactions.</p> : <>
      <p>{candidates.length} candidate {candidates.length === 1 ? 'transaction' : 'transactions'}. A program match alone does not prove a transfer.</p>
      {candidates.slice(offset, offset + 10).map(({ sig, time }) => <TraceBridgeEvidence key={sig} signature={sig} time={time} open={selected === sig} onOpen={() => setSelected(current => current === sig ? null : sig)}/>)}
      {candidates.length > 10 && <div className="mt-3 flex items-center gap-3 text-sm">
        <button type="button" className="rounded border px-3 py-1 disabled:opacity-40" disabled={!page} onClick={() => { setSelected(null); setPage(page - 1); }}>Previous</button>
        <span>{offset + 1}–{Math.min(offset + 10, candidates.length)} of {candidates.length}</span>
        <button type="button" className="rounded border px-3 py-1 disabled:opacity-40" disabled={offset + 10 >= candidates.length} onClick={() => { setSelected(null); setPage(page + 1); }}>Next</button>
      </div>}
    </>}
  </div>;
}