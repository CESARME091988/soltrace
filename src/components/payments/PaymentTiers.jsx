import { Check } from 'lucide-react';
import { Link } from '@tanstack/react-router';
export default function PaymentTiers() {
  return <div className="mt-6 grid gap-4 sm:grid-cols-2">
    <article className="flex flex-col gap-4 rounded-lg border border-primary/40 bg-card p-5">
      <div><small>AVAILABLE NOW</small><h2>Free</h2></div>
      <p>Full investigations on Solana. No payment required.</p>
      <ul className="flex-1 space-y-2 text-sm text-muted-foreground">
        {['Unlimited trace depth', 'Cross-chain CCTP and memecoin detour tracing', 'Saved investigations and PDF reports'].map(feature => <li className="flex items-start gap-2" key={feature}><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true"/>{feature}</li>)}
      </ul>
      <Link to="/trace" className="action self-start">Start a free investigation</Link>
    </article>
    <article className="flex flex-col gap-4 rounded-lg border bg-card p-5">
      <div><small>PLANNED</small><h2>Coming Soon</h2></div>
      <p>A future paid tier is planned with SOL and SolTrace coin as payment options.</p>
      <p>Payments are not open yet.</p>
    </article>
  </div>;
}