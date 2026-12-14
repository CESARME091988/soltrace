import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { TELEGRAM_URL, TRACE_CONTRACT, X_URL } from '@/lib/soltrace-social';

const shortContract = value => (value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-6)}` : value);

function XGlyph() {
  return <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
    <path d="M18.9 2H22l-6.8 7.8L22.6 22h-6.3l-4.9-6.4L5.7 22H2.6l7.3-8.3L1.7 2h6.4l4.5 5.9L18.9 2Zm-1.1 18h1.7L7.3 3.8H5.5L17.8 20Z"/>
  </svg>;
}

function TelegramGlyph() {
  return <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
    <path d="M21.9 4.4 18.7 19.5c-.2 1-.9 1.2-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.7 12.9l-4.5-1.4c-1-.3-1-1 .2-1.5L20.5 3.1c.8-.3 1.5.2 1.4 1.3Z"/>
  </svg>;
}

// Thin strip above the top bar: the $TRACE contract plus the community links.
export default function TokenBanner() {
  const [copied, setCopied] = useState(false);
  if (!TRACE_CONTRACT && !TELEGRAM_URL && !X_URL) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(TRACE_CONTRACT);
      setCopied(true);
      toast.success('Contract copied', { duration: 1600 });
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('Clipboard unavailable. Select the address to copy it.');
    }
  }

  return <div className="st-tokenbar">
    <div className="st-tokenbar-inner">
      {TRACE_CONTRACT && <div className="st-tokenbar-contract">
        <span className="st-tokenbar-tag">$TRACE</span>
        <span className="st-tokenbar-label">Contract</span>
        <button type="button" className="st-tokenbar-copy" onClick={copy} title={`Copy ${TRACE_CONTRACT}`} aria-label={`Copy the $TRACE contract ${TRACE_CONTRACT}`}>
          <span className="st-tokenbar-full">{TRACE_CONTRACT}</span>
          <span className="st-tokenbar-short">{shortContract(TRACE_CONTRACT)}</span>
          {copied ? <Check size={12} aria-hidden="true"/> : <Copy size={12} aria-hidden="true"/>}
        </button>
      </div>}

      <div className="st-tokenbar-links">
        {TELEGRAM_URL && <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label="SolTrace on Telegram" title="SolTrace on Telegram">
          <TelegramGlyph/><span>Telegram</span>
        </a>}
        {X_URL && <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label="SolTrace on X" title="SolTrace on X">
          <XGlyph/><span>X</span>
        </a>}
      </div>
    </div>
  </div>;
}