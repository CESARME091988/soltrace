import BrandMark from '@/components/app/BrandMark';
import Address from '@/components/Address';
import { short, utc } from '@/lib/trace-model';

// A compact case-file header: brand, the wallet as the title, the full address
// with its copy control, and when the snapshot was taken.
export default function SharedHeader({ report, snapshot }) {
  return <header className="sc-header">
    <div className="sc-brand"><BrandMark size={22}/><span>SolTrace</span></div>
    <div className="sc-head-main">
      <h1 className="sc-title">{short(report.wallet)}</h1>
      <span className="sc-badge">Shared snapshot</span>
    </div>
    <div className="sc-head-meta">
      <Address address={report.wallet}/>
      {snapshot?.takenAt ? <span className="sc-meta">Snapshot {utc(snapshot.takenAt)}</span> : null}
    </div>
  </header>;
}