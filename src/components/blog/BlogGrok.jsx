import { Section, Note } from '@/components/blog/BlogProse';

const STEPS = [
  ['01', 'Run the trace', 'Any investigation can produce the brief.'],
  ['02', 'Copy the Handoff Brief', 'Wallet, token contract, earliest observed funder, cluster, bridge exits.'],
  ['03', 'Paste it into your bot', 'Your own Grok Bot, on your own account.'],
  ['04', 'Ask in plain English', 'The bot answers with your brief as context.'],
];

export default function BlogGrok() {
  return <Section id="soltrace-x-grok-bot" n="Grok Bot" title="SOLTRACE x Grok Bot: the data behind my AI agent">
    <p>Every investigation can produce a <b>Handoff Brief</b>: the wallet, the token contract, the earliest observed funder, the cluster it sits in, and any bridge exits. It is a compact statement of what the trace established, written to be pasted somewhere else.</p>

    <p>Paste that into your own Grok Bot and you can talk about the wallet instead of reading rows: <i>"Who on X is talking about this wallet?"</i>, <i>"Do the top holders share a funder?"</i>, <i>"Ping me if this wallet moves."</i></p>

    <ul className="st-steps">
      {STEPS.map(([n, title, text]) => <li key={n}>
        <b>{n} · {title}</b>
        {text}
      </li>)}
    </ul>

    <Note>
      <p><b>SOLTRACE never controls your bot, your keys or your accounts.</b> It produces the brief. Everything the bot does with it happens on your side, with your credentials and your instructions.</p>
    </Note>
  </Section>;
}