import { ArrowDown } from 'lucide-react';
import ShareReport from '@/components/share/ShareReport';
import '@/components/report/case-hero.css';

export default function CaseHero() {
  return <div className="case-cinema">
    <div className="case-horizon" aria-hidden="true"><i /></div>
    <div className="case-cinema-copy">
      <h1><strong>$6.3B</strong>{' '}<b>stolen.</b></h1>
      <p className="case-byline">TraderTraitor · 29 Oct 2026 · 11 chains</p>
      <p className="case-ledger" title="Reported November 29 snapshot, not a live feed"><strong>$2.35B</strong> still moving · <strong>$2.85B</strong> frozen</p>
    </div>
    <div className="case-scroll" aria-hidden="true">Scroll<ArrowDown size={14} /></div>
    <div className="case-share"><ShareReport /></div>
  </div>;
}