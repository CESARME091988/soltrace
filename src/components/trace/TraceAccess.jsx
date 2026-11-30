import { Link } from '@tanstack/react-router';
import { tiers } from '@/lib/solana-tiers';

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const short = wallet => (wallet && wallet.length > 12 ? `${wallet.slice(0, 6)}…${wallet.slice(-6)}` : wallet);

export default function TraceAccess({ loading, error, user, pass, preview, signIn, retry }) {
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
  if (pass) return <p role="status">{tiers[pass.tier].name} active until {date.format(new Date(pass.until))} UTC.</p>;
  if (preview?.exhausted) return <div className="trace-meter" role="status">
    <span>Free preview used · {preview.pagesUsed} of {preview.pages} pages · wallet <span className="font-mono">{short(preview.wallet)}</span></span>
    <Link viewTransition to="/payments" className="action">View plans</Link>
  </div>;
  if (preview) return <div className="trace-meter" role="status">
    <span>{preview.started ? `Free preview · ${preview.remaining} of ${preview.pages} pages left on ${short(preview.wallet)}` : `Free preview available · one wallet · up to ${preview.pages} pages`}</span>
    <Link viewTransition to="/payments">Upgrade</Link>
  </div>;
  return <div><p>You need an active pass to trace a wallet.</p><Link to="/payments" className="action">View plans</Link></div>;
}