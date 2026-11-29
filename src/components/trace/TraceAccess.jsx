import { Link } from '@tanstack/react-router';
import { tiers } from '@/lib/solana-tiers';

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

export default function TraceAccess({ loading, error, user, pass, signIn, retry }) {
  if (loading) return <p role="status">Checking tracing access…</p>;
  if (error) return <div><p role="alert">Could not check your tracing access.</p><button type="button" className="action" onClick={retry}>Try again</button></div>;
  if (!user) return <div><p>Sign in to use a tracing pass.</p><button type="button" className="action" onClick={signIn}>Sign in</button></div>;
  if (!pass) return <div><p>You need an active pass to trace a wallet.</p><Link to="/payments" className="action">View plans</Link></div>;
  return <p role="status">{tiers[pass.tier].name} active until {date.format(new Date(pass.until))} UTC.</p>;
}