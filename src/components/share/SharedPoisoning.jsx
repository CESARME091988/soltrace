import { useState } from 'react';
import AddressPair from '@/components/trace/AddressPair';
import { utc } from '@/lib/trace-model';
import '@/components/trace/address-pair.css';

// Lookalike dust, collapsed until asked for, with the address it copies.
export default function SharedPoisoning({ poison }) {
  const [open, setOpen] = useState(false);
  const addresses = `${poison.addresses} lookalike ${poison.addresses === 1 ? 'address' : 'addresses'}`;
  const dust = `${poison.dust} dust ${poison.dust === 1 ? 'transfer' : 'transfers'}`;
  return <section className="sc-section sc-poison">
    <button type="button" className="sc-poison-head" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span className="sc-poison-title">Address poisoning</span>
      <span className="sc-meta">{addresses} · {dust}</span>
      <span className="sc-poison-toggle" aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="sc-poison-body">
      {poison.attempts.map(attempt => <div key={attempt.lookalike}>
        <AddressPair lookalike={attempt.lookalike} real={attempt.real}/>
        <p className="sc-meta">{attempt.count} dust {attempt.count === 1 ? 'transfer' : 'transfers'} · first {utc(attempt.time)}</p>
      </div>)}
    </div>}
  </section>;
}