import { Link } from '@tanstack/react-router';

// Where the investigation can go. It lives in the compact chrome row, never
// under the workstation, so the page itself never grows past one viewport.
export default function InvestigationNav({ className }) {
  return <nav className={className} aria-label="Investigation navigation">
    <Link to="/trace">New investigation</Link>
    <Link to="/trace" hash="investigation-history">Saved</Link>
    <Link to="/intelligence">Intelligence</Link>
  </nav>;
}