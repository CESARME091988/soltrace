import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { copyText, starterPrompts } from '@/lib/grok-bot';

export default function PromptLibrary() {
  const [copied, setCopied] = useState('');

  async function copy(prompt) {
    const ok = await copyText(prompt.body);
    if (!ok) {
      toast.error('Copy failed. Select the prompt text and copy it manually.');
      return;
    }
    setCopied(prompt.id);
    toast.success('Copied!');
    setTimeout(() => setCopied(current => (current === prompt.id ? '' : current)), 2000);
  }

  return <div className="grok-stack">
    <p className="grok-note">Paste any of these into Grok Bot before you load a wallet. Every prompt asks for verifiable on-chain data and public posts only.</p>
    {starterPrompts.map(prompt => <article key={prompt.id} className="grok-prompt">
      <div className="grok-section-head">
        <strong>{prompt.title}</strong>
        <button type="button" className="grok-copy" onClick={() => copy(prompt)}>
          {copied === prompt.id ? <Check size={12} aria-hidden="true"/> : <Copy size={12} aria-hidden="true"/>}
          {copied === prompt.id ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="grok-prompt-body">{prompt.body}</pre>
    </article>)}
  </div>;
}