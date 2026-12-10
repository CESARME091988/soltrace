import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Sparkles, X } from 'lucide-react';

const KEY = 'soltrace-whats-new-2026-12';

export default function WhatsNew() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(window.localStorage.getItem(KEY) !== 'dismissed');
  }, []);

  if (!open) return null;

  const dismiss = () => {
    window.localStorage.setItem(KEY, 'dismissed');
    setOpen(false);
  };

  return <aside className="st-whatsnew" aria-label="What's new">
    <Sparkles size={15} aria-hidden="true" />
    <p><strong>New in the trace document:</strong> bridge detection, entity labels, deposit-address and poisoning signals, a timeline with cross-chain events, case notes, and a case report you can export as PDF.</p>
    <Link to="/trace">Open a trace</Link>
    <button type="button" onClick={dismiss} aria-label="Dismiss what's new"><X size={14} aria-hidden="true" /></button>
  </aside>;
}