import { AtSign, Globe, KeyRound, Send } from 'lucide-react';
import { GROK_BOT_TEMPLATE_URL } from '@/lib/grok-bot';
import { soltraceSiteUrl } from '@/lib/soltrace-page-meta';

const steps = [
  {
    icon: Globe,
    title: 'Point your Grok Bot at SolTrace',
    body: <>Open your Grok Bot and send it <span className="mono">{soltraceSiteUrl}</span>. It works free in the bot&apos;s browser, with no wallet connect needed.</>,
  },
  {
    icon: KeyRound,
    title: 'Optional: save your login in the Vault',
    body: <>If you use a SolTrace account, store the login in Grok Bot&apos;s Vault (Settings &gt; Vault) so the bot can sign in for you.</>,
  },
  {
    icon: AtSign,
    title: 'Optional: connect your X account',
    body: <>Public X search already works out of the box. Connecting your X account lets the bot cross-reference wallets against live threads, profiles and your bookmarks.</>,
  },
  {
    icon: Send,
    title: 'Hand off a trace',
    body: <>Click <strong>Send to Grok Bot</strong> on any wallet trace, copy the brief or export the JSON, then paste it into your Grok Bot chat.</>,
  },
];

export default function SetupGuide() {
  return <div className="grok-stack">
    <ol className="grok-steps">
      {steps.map((step, index) => <li key={step.title} className="grok-step">
        <span className="grok-step-num">{index + 1}</span>
        <div>
          <strong><step.icon size={13} aria-hidden="true"/> {step.title}</strong>
          <p>{step.body}</p>
        </div>
      </li>)}
    </ol>

    <div className="grok-template">
      <div>
        <strong>One-click SolTrace investigator bot template</strong>
        <p>Optional. Loads a ready-made Grok Bot with these workflows and SolTrace already open.</p>
      </div>
      {GROK_BOT_TEMPLATE_URL
        ? <a className="grok-btn" href={GROK_BOT_TEMPLATE_URL} target="_blank" rel="noreferrer">Open template</a>
        : <span className="grok-soon">Template link coming soon</span>}
    </div>
  </div>;
}