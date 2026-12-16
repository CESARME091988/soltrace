import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, BadgeCheck, CircleHelp, Eye, Sparkles } from 'lucide-react';
import { useTraceGuide } from '@/components/trace-guide/TraceGuideProvider';
import { answerQuestion, buildCaptureSummary, buildInsight, guideLimitation, matchQuestion } from '@/lib/trace-guide';
import { sampleNotice, sampleSteps } from '@/lib/trace-guide-sample';

function Sample() {
  const [step, setStep] = useState(0);
  const item = sampleSteps[step];
  return <div className="tg-sample">
    <p className="tg-sample-badge"><BadgeCheck size={13} aria-hidden="true" /> {sampleNotice}</p>
    <h4>{item.title}</h4>
    {item.lines.map(line => <p key={line} className="tg-line">{line}</p>)}
    <div className="tg-row">
      <button type="button" className="tg-ghost" onClick={() => setStep(value => Math.max(0, value - 1))} disabled={step === 0}>Back</button>
      {step < sampleSteps.length - 1
        ? <button type="button" className="tg-action" onClick={() => setStep(value => value + 1)}>Next <ArrowRight size={14} aria-hidden="true" /></button>
        : <Link to="/trace" className="tg-action">Start with a real address <ArrowRight size={14} aria-hidden="true" /></Link>}
    </div>
  </div>;
}

export default function TraceGuidePanel({ onClose }) {
  const guide = useTraceGuide();
  const ctx = guide.caseContext;
  const sampleOpen = guide.sample;
  const setSampleOpen = guide.setSample;
  const [answer, setAnswer] = useState(null);
  const [question, setQuestion] = useState('');
  const [showCaveats, setShowCaveats] = useState(false);

  const capture = useMemo(() => buildCaptureSummary(ctx), [ctx]);
  const insight = useMemo(() => buildInsight(ctx), [ctx]);

  const showEvidence = evidence => {
    if (!evidence) return;
    if (evidence.wallet) guide.requestWallet(evidence.wallet);
    guide.requestSection(evidence.section);
    guide.setMood('explain');
  };

  const ask = id => {
    const result = answerQuestion(id, ctx);
    if (result) setAnswer(result);
    guide.setMood('explain');
  };

  const submit = event => {
    event.preventDefault();
    const id = matchQuestion(question);
    const result = id ? answerQuestion(id, ctx) : null;
    setAnswer(result ?? { title: 'Not covered by this case', body: [guideLimitation], evidence: null });
    guide.setMood('explain');
  };

  if (sampleOpen) {
    return <div className="tg-body">
      <Sample />
      <button type="button" className="tg-ghost" onClick={() => setSampleOpen(false)}>Back to Trace</button>
    </div>;
  }

  if (!ctx) {
    return <div className="tg-body">
      <p className="tg-lead">Hi, I’m Trace. I can show you how to follow a wallet’s activity.</p>
      <p className="tg-line">I’m an automated guide: I read the same pages your investigation reads and point at the evidence behind each sentence.</p>
      <div className="tg-actions">
        <button type="button" className="tg-action" onClick={() => guide.startTour()}>Guide me</button>
        <button type="button" className="tg-action tg-action--quiet" onClick={() => setSampleOpen(true)}>Try a sample</button>
        <button type="button" className="tg-ghost" onClick={onClose}>Explore on my own</button>
      </div>
      {guide.resume?.investigationId && <div className="tg-resume">
        <p className="tg-eyebrow">Where you left off</p>
        <Link to="/trace/$investigationId" params={{ investigationId: guide.resume.investigationId }} className="tg-resume-link">
          {guide.resume.name || 'Saved investigation'} · {guide.resume.transactions ?? 0} transfers
        </Link>
      </div>}
      <p className="tg-note">I never ask for a wallet connection, a signature or a seed phrase, and I never send your case anywhere.</p>
    </div>;
  }

  return <div className="tg-body">
    <section className="tg-block">
      <p className="tg-eyebrow">What was captured</p>
      {capture.lines.map(line => <p key={line} className="tg-line">{line}</p>)}
      <p className={`tg-stop ${ctx.partial ? 'is-partial' : ''}`}>{capture.stop}</p>
    </section>

    {ctx.focused && <section className="tg-block tg-focused">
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
        {answer.evidence && <button type="button" className="tg-ghost" onClick={() => showEvidence(answer.evidence)}><Sparkles size={13} aria-hidden="true" /> {answer.evidence.label}</button>}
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