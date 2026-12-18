import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Fingerprint, ShieldCheck, Sparkles } from 'lucide-react';
import AppModuleIcon from '@/components/app/AppModuleIcon';
import { visibleModules } from '@/components/app/modules';
import { cases } from '@/components/workspace/tree-data';
import WhatsNew from '@/components/app/WhatsNew';
import TraceStage from '@/components/home/TraceStage';
import { readTraceGuideFlag } from '@/lib/trace-guide-flag';
import { useAuth } from '@/lib/AuthContext';

export default function Launcher() {
  const { user, isLoadingAuth } = useAuth();
  // Server and first client render agree; the rollback is applied after mount.
  const [traceOn, setTraceOn] = useState(true);
  useEffect(() => { setTraceOn(readTraceGuideFlag()); }, []);

  return <>
    {traceOn && <TraceStage />}

    <div className="st-home">
      <div className="st-home-main">
        {!traceOn && <section className="st-hero">
          <p className="st-eyebrow">SolTrace workspace</p>
          <h1>Solana intelligence, <span>organized</span>.</h1>
          <p className="st-lede">Trace finalized wallet flows, inspect counterparties on an interactive network, and build a case you can save, publish or export. Full investigations are free for every signed-in investigator.</p>

          <div className="st-hero-notes">
            <span><ShieldCheck size={13} aria-hidden="true" /> Free full access</span>
            <span><Sparkles size={13} aria-hidden="true" /> Solana mainnet, finalized data</span>
            <span><Fingerprint size={13} aria-hidden="true" /> {cases.length} public case files</span>
          </div>
        </section>}

        <section className="st-section" id="all-applications" aria-labelledby="launcher-apps-title">
          <div className="st-section-head">
            <h2 id="launcher-apps-title">Applications</h2>
            <p>{isLoadingAuth ? 'Loading your workspace…' : user ? 'Signed in · full investigation access' : 'Sign in to trace, save and publish'}</p>
          </div>
          {traceOn && <div className="st-hero-notes">
            <span><ShieldCheck size={13} aria-hidden="true" /> Free full access</span>
            <span><Sparkles size={13} aria-hidden="true" /> Solana mainnet, finalized data</span>
            <span><Fingerprint size={13} aria-hidden="true" /> {cases.length} public case files</span>
          </div>}
          <div className="st-grid">
            {visibleModules(user).map(module => <Link key={module.id} to={module.to} className="st-module">
              <AppModuleIcon module={module} locked={module.auth && !user} />
              <span className="st-module-label">{module.name}</span>
              <span className="st-module-desc">{module.description}</span>
            </Link>)}
          </div>
        </section>

        <Link to="/blog/follow-the-money" className="st-blog-teaser">
          <span className="st-blog-teaser-body">
            <span className="st-blog-teaser-eyebrow">Engineering note</span>
            <span className="st-blog-teaser-title">Follow the Money</span>
            <span className="st-blog-teaser-desc">How Solana transaction history becomes an investigation. Historical prices, onchain evidence, clearer investigations.</span>
          </span>
          <span className="st-blog-teaser-go">Read the article<span aria-hidden="true">→</span></span>
        </Link>
      </div>

      <aside className="st-home-rail" aria-label="What is new in the trace document">
        <WhatsNew />
      </aside>
    </div>

    <p className="st-footnote st-home-foot">
      SolTrace reads finalized Solana transactions through Helius. An association in a transaction does not establish ownership of a wallet, and reported case figures are not live balances. Historical USD values are informational only. <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer">Price data by CoinGecko</a>.{' '}Read the engineering note, <Link to="/blog/follow-the-money">Follow the Money</Link>.
    </p>
  </>;
}