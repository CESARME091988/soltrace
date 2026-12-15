import { Link } from '@tanstack/react-router';

// The one call to action a public snapshot carries, plus what the snapshot is
// and is not.
export default function SharedFooter() {
  return <footer className="sc-footer">
    <div>
      <p className="sc-cta">Trace any Solana wallet free at sol-trace.app</p>
      <p className="sc-meta">This snapshot is historical. It does not update, and it does not establish ownership or intent.</p>
    </div>
    <Link to="/trace" className="action">Open SolTrace</Link>
  </footer>;
}