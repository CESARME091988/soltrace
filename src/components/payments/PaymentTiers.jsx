import { Check } from 'lucide-react';
import { tiers } from '@/lib/solana-tiers';

export default function PaymentTiers({ ready, busy, onSelect }) {
  return <div className="mt-6 grid gap-4 md:grid-cols-3">
    {Object.entries(tiers).map(([key, tier]) => <article key={key} className="flex flex-col gap-4 rounded-lg border bg-card p-5">
      <div><small>{tier.duration} ACCESS</small><h2>{tier.name}</h2></div>
      <div className="font-mono text-2xl font-semibold">{tier.sol} SOL</div>
      <ul className="mb-2 flex-1 space-y-2 text-sm text-muted-foreground">
        {tier.features.map(feature => <li className="flex items-start gap-2" key={feature}><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true"/>{feature}</li>)}
      </ul>
      {ready && key !== 'full' ? <button className="action self-start disabled:opacity-50" type="button" disabled={busy} onClick={() => onSelect(key)}>Pay in Solana</button>
        : <span className="text-sm text-muted-foreground">{key === 'full' ? 'Not yet available' : 'Checkout not yet open'}</span>}
    </article>)}
  </div>;
}