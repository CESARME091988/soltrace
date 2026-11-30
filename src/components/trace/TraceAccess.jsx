import { Link } from '@tanstack/react-router';
import { tiers } from '@/lib/solana-tiers';

export default function TraceAccess({ loading, error, user, pass, signIn, retry }) {
  if (loading) return <p role="status">Checking tracing access…</p>;
  if (error) return <div><p role="alert">Could not check your tracing access.</p><button type="button" className="action" onClick={retry}>Try again</button></div>;
  if (!user) return <div><p>Sign in to trace a wallet.</p><button type="button" className="action" onClick={signIn}>Sign in</button></div>;
  if (pass?.ownerTest) return <div className="trace-meter">
    <span role="status">Staff test mode · {tiers[pass.tier].name} · No payment required</span>
    <nav className="flex flex-wrap gap-3" aria-label="Staff test tiers">
      {Object.entries(tiers).map(([key, tier]) => <Link key={key} to="/trace" search={previous => ({ ...previous, testTier: key })}
        aria-current={pass.tier === key ? 'true' : undefined} className={pass.tier === key ? 'font-semibold text-primary' : 'underline'}>{tier.name}</Link>)}
    </nav>
  </div>;
  return <p role="status">Full investigations are free. No payment required.</p>;
}