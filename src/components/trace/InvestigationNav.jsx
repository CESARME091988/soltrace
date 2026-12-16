import { Link } from '@tanstack/react-router';

// Where the investigation can go back to. It lives in the run's own bars, never
// under the workstation, so the page itself never grows past one viewport.
export default function InvestigationNav({ className }) {
  return <nav className={className} aria-label="Investigation navigation">
    <Link to="/trace" hash="investigation-history">Saved investigations</Link>
    <Link to="/trace" hash="shared-investigations">Shared investigations</Link>
  </nav>;
}