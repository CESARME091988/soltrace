import { Link } from '@tanstack/react-router';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { sampleNotice, sampleSteps } from '@/lib/trace-guide-sample';

// The sample is a fixed, fictional walkthrough. It creates nothing, queries
// nothing and is never mixed with a real case.
export default function SampleDialog({ open, onOpenChange }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-2xl">
      <DialogTitle>Explore a sample</DialogTitle>
      <p className="tr-sample-notice">{sampleNotice}</p>
      <div className="tr-sample-steps">
        {sampleSteps.map((step, index) => <section key={step.id}>
          <h3>{String(index + 1).padStart(2, '0')} · {step.title}</h3>
          {step.lines.map(line => <p key={line}>{line}</p>)}
        </section>)}
      </div>
      <div className="tr-sample-actions">
        <Link to="/trace" className="tr-cta" onClick={() => onOpenChange(false)}>Start with a real address →</Link>
      </div>
    </DialogContent>
  </Dialog>;
}