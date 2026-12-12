import { useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import FeedbackForm from '@/components/feedback/FeedbackForm';
import '@/components/feedback/feedback.css';

export default function FeedbackDialog({ open, defaultVia, traceAddress, onClose }) {
  const [sent, setSent] = useState(false);
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent className="fb-dialog">
      <DialogHeader className="fb-head">
        <span className="fb-eyebrow"><MessageSquarePlus size={13} aria-hidden="true"/> Community feedback</span>
        <DialogTitle className="fb-title">Send feedback to SolTrace</DialogTitle>
        <DialogDescription className="fb-lede">
          Feature requests, bugs and investigation ideas go straight to the SolTrace team. Nothing you send here is published.
        </DialogDescription>
      </DialogHeader>
      {sent
        ? <div className="fb-done">
            <strong>Thanks — feedback received!</strong>
            <p>Your note is in the private review queue. If you left a handle, that is where a reply would go.</p>
            <button type="button" className="fb-submit" onClick={onClose}>Close</button>
          </div>
        : <FeedbackForm defaultVia={defaultVia} traceAddress={traceAddress} onSent={() => setSent(true)}/>}
    </DialogContent>
  </Dialog>;
}