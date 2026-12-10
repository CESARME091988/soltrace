import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Sparkles, X } from 'lucide-react';

const KEY = 'soltrace-whats-new-2026-12-b';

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
    <p><strong>New in the trace document:</strong> deBridge orders now decode their destination chain and receiver, exchange hot wallets are labeled, large recipients are checked for forwarding to an exchange, poisoning lookalikes are caught on the first four and last four characters, and the case report carries your pinned wallets into every export.</p>
    <Link to="/trace">Open a trace</Link>
    <button type="button" onClick={dismiss} aria-label="Dismiss what's new"><X size={14} aria-hidden="true" /></button>
  </aside>;
}