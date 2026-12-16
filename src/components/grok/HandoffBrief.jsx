import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Check, Copy, Download, FileJson, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { briefPresets, buildGrokBrief, copyText, downloadCaseJson } from '@/lib/grok-bot';
import { short } from '@/lib/trace-model';

export default function HandoffBrief({ context, onClose }) {
  const [preset, setPreset] = useState(briefPresets[0].id);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  const brief = useMemo(() => (context ? buildGrokBrief(context, preset) : ''), [context, preset]);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    const ok = await copyText(brief);
    if (!ok) {
      toast.error('Copy failed. Select the brief text and copy it manually.');
      return;
    }
    setCopied(true);
    toast.success('Copied!');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  if (!context) {
    return <div className="grok-empty">
      <FileJson size={20} aria-hidden="true"/>
      <p>Open a wallet trace, then choose <strong>Send to Grok Bot</strong> to load that investigation into a brief.</p>
      <Link to="/trace" className="grok-btn" onClick={onClose}>Open the wallet tracer</Link>
    </div>;
  }

  return <div className="grok-stack">
    <div className="grok-loaded">
      <span className="grok-chip"><Wallet size={12} aria-hidden="true"/> <span className="mono">{short(context.wallet)}</span></span>
      <span className="grok-chip">{context.stats.transactions} transactions</span>
      {context.tokenCA && <span className="grok-chip">{context.tokenSymbol ? `Token $${context.tokenSymbol}` : 'Token CA'}</span>}
      {context.exits?.total > 0 && <span className={`grok-chip${context.exits.unresolved ? ' grok-chip-warn' : ''}`}>{context.exits.resolved}/{context.exits.total} bridge exits</span>}
      {context.stats.partial && <span className="grok-chip grok-chip-warn">Partial trace</span>}
    </div>

    {context.serviceAccounts?.length > 0 && <details className="grok-service">
      <summary>Service / protocol accounts · {context.serviceAccounts.length}</summary>
      <ul>
        {context.serviceAccounts.map(account => <li key={account.address}>
          <span className="mono">{short(account.address)}</span>
          <span>{account.reason || 'service account'}</span>
          <span className="mono">{account.count} tx</span>
        </li>)}
      </ul>
    </details>}

    <div>
      <p className="grok-label">Workflow preset</p>
      <div className="grok-presets">
        {briefPresets.map(item => <button key={item.id} type="button" className="grok-preset" aria-pressed={preset === item.id} onClick={() => setPreset(item.id)}>
          <span>
            <strong>{item.label}</strong>
            <span>{item.summary}</span>
          </span>
        </button>)}
      </div>
    </div>

    <div className="grok-actions">
      <button type="button" className="grok-btn" onClick={copy}>
        {copied ? <Check size={14} aria-hidden="true"/> : <Copy size={14} aria-hidden="true"/>}
        {copied ? 'Copied!' : 'Copy brief for Grok Bot'}
      </button>
      <button type="button" className="grok-btn-quiet" onClick={() => { downloadCaseJson(context); toast.success('Case JSON downloaded.'); }}>
        <Download size={14} aria-hidden="true"/> Export case JSON
      </button>
    </div>

    <div>
      <div className="grok-section-head">
        <span>Brief preview</span>
        <span>{brief.length.toLocaleString('en-US')} characters</span>
      </div>
      <pre className="grok-preview" aria-label="Handoff brief preview">{brief}</pre>
    </div>

    <p className="grok-note">Local only: nothing here is uploaded or published. The brief and the JSON snapshot leave this device only when you paste or drop them into your own Grok Bot.</p>
  </div>;
}