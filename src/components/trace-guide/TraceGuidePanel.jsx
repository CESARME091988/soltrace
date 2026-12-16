import { useMemo, useState } from 'react';
import { CircleHelp, Eye } from 'lucide-react';
import { amountText, answerQuestion, buildCaptureSummary, buildInsight, guideLimitation, matchQuestion } from '@/lib/trace-guide';
import { short } from '@/lib/trace-model';

// Everything here resolves to a row of the case on screen. No model is called
// and nothing is sent anywhere.
const showEvidence = evidence => {
  if (!evidence) return;
  if (evidence.wallet) window.dispatchEvent(new CustomEvent('soltrace:trace-guide', { detail: { type: 'wallet', address: evidence.wallet } }));
  if (evidence.section) window.dispatchEvent(new CustomEvent('soltrace:trace-guide', { detail: { type: 'section', id: evidence.section } }));
};

export default function TraceGuidePanel({ context }) {
  const ctx = context;
  const [answer, setAnswer] = useState(null);
  const [question, setQuestion] = useState('');
  const [showCaveats, setShowCaveats] = useState(false);

  const capture = useMemo(() => buildCaptureSummary(ctx), [ctx]);
  const insight = useMemo(() => buildInsight(ctx), [ctx]);

  const ask = id => setAnswer(answerQuestion(id, ctx));

  const submit = event => {
    event.preventDefault();
    const id = matchQuestion(question);
    setAnswer(id ? answerQuestion(id, ctx) : { title: 'Not covered by this case', body: [guideLimitation], evidence: null });
  };

  if (!ctx) return null;

  return <div className="tg-body">
    <section className="tg-block">
      <p className="tg-eyebrow">What was captured</p>
      {capture.lines.map(line => <p key={line} className="tg-line">{line}</p>)}
      <p className={`tg-stop ${ctx.partial ? 'is-partial' : ''}`}>{capture.stop}</p>
    </section>

    {ctx.selection && <section className="tg-block tg-focused">
      <p className="tg-eyebrow">Selected in the report</p>
      <p className="tg-line">{ctx.selection.direction === 'out' ? 'Outgoing path to' : 'Incoming path from'} <b className="tg-mono">{ctx.selection.label || short(ctx.selection.peer)}</b> · {ctx.selection.legs.length} transfer{ctx.selection.legs.length === 1 ? '' : 's'}</p>
      {ctx.selection.legs.map(leg => <p key={`${leg.signature}:${leg.units}:${leg.time}`} className="tg-line tg-mono">{amountText(leg)} · {new Date(leg.time * 1000).toLocaleString('en-US', { timeZone: 'UTC' })} UTC · {leg.signature.slice(0, 10)}…</p>)}
      {ctx.selection.shared && <p className="tg-caveat">These transfers share one signature, so they settled together.</p>}
      <button type="button" className="tg-ghost" onClick={() => showEvidence({ section: 'transfers', wallet: ctx.selection.peer })}>Show these rows</button>
    </section>}

    {ctx.focused && !ctx.selection && <section className="tg-block tg-focused">
      <p className="tg-eyebrow">Selected in the report</p>
      <p className="tg-mono">{ctx.focused.address}</p>
      <p className="tg-line">{ctx.focused.label || 'No label'} · {ctx.focused.out} out, {ctx.focused.in} in{ctx.focused.first ? ` · first seen ${new Date(ctx.focused.first * 1000).toLocaleString('en-US', { timeZone: 'UTC' })} UTC` : ''}</p>
      <button type="button" className="tg-ghost" onClick={() => showEvidence({ section: 'transfers', wallet: ctx.focused.address })}>Show its transfers</button>
    </section>}

    <section className="tg-block">
      <p className="tg-eyebrow">Worth checking</p>
      <p className="tg-insight" aria-live="polite">{insight.headline}</p>
      {insight.facts.map(fact => <p key={fact} className="tg-line">{fact}</p>)}
      {insight.evidence && <button type="button" className="tg-action" onClick={() => showEvidence(insight.evidence)}><Eye size={14} aria-hidden="true" /> {insight.evidence.label}</button>}
      <button type="button" className="tg-ghost" onClick={() => setShowCaveats(value => !value)} aria-expanded={showCaveats}>
        <CircleHelp size={13} aria-hidden="true" /> {showCaveats ? 'Hide what weakens this' : 'What weakens this reading?'}
      </button>
      {showCaveats && insight.caveats.map(caveat => <p key={caveat} className="tg-caveat">{caveat}</p>)}
    </section>

    <section className="tg-block">
      <p className="tg-eyebrow">Ask about this case</p>
      <div className="tg-chips">
        {insight.followUps.map(item => <button key={item.id} type="button" className="tg-chip" onClick={() => ask(item.id)}>{item.label}</button>)}
      </div>
      {answer && <div className="tg-answer" aria-live="polite">
        <h4>{answer.title}</h4>
        {answer.body.map(line => <p key={line} className="tg-line">{line}</p>)}
        {answer.evidence && <button type="button" className="tg-ghost" onClick={() => showEvidence(answer.evidence)}>{answer.evidence.label}</button>}
      </div>}
      <form className="tg-ask" onSubmit={submit}>
        <label htmlFor="tg-question" className="tg-eyebrow">Ask in your own words</label>
        <div className="tg-row">
          <input id="tg-question" value={question} onChange={event => setQuestion(event.target.value)} placeholder="Why this path?" autoComplete="off" />
          <button type="submit" className="tg-action" disabled={!question.trim()}>Ask</button>
        </div>
        <p className="tg-note">{guideLimitation}</p>
      </form>
    </section>
  </div>;
}