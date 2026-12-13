import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, BookOpen, Fingerprint, Milestone, Radar, ShieldCheck, Sparkles } from 'lucide-react';
import AppModuleIcon from '@/components/app/AppModuleIcon';
import RecentInvestigations from '@/components/app/RecentInvestigations';
import { visibleModules } from '@/components/app/modules';
import { cases } from '@/components/workspace/tree-data';
import WhatsNew from '@/components/app/WhatsNew';
import { useAuth } from '@/lib/AuthContext';

const caseDescriptions = {
  '001': 'Breach timeline, cross-chain fund flows, Solana transfers and recovery status.',
  '002': 'The Solana mint against the Ethereum market, then the open Solana trace.',
};

export default function Launcher() {
  const { user, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  const [address, setAddress] = useState('');

  function submit(event) {
    event.preventDefault();
    const value = address.trim();
    void navigate({ to: '/trace', search: value ? { address: value } : {} });
  }

  return <>
    <div className="st-home">
      <div className="st-home-main">
        <section className="st-hero">
          <p className="st-eyebrow">SolTrace workspace</p>
          <h1>Solana intelligence, <span>organized</span>.</h1>
          <p className="st-lede">Trace finalized wallet flows, inspect counterparties on an interactive network, and build a case you can save, publish or export. Full investigations are free for every signed-in investigator.</p>

          <form className="st-launch" role="search" onSubmit={submit}>
            <div className="st-launch-field">
              <Radar size={17} aria-hidden="true" />
              <input
                value={address}
                onChange={event => setAddress(event.target.value)}
                placeholder="Paste a Solana wallet address to begin"
                aria-label="Solana wallet address"
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="off"
                maxLength={100}
              />
            </div>
            <button type="submit" className="st-btn-primary">Start investigation <ArrowRight size={15} aria-hidden="true" /></button>
          </form>

          <div className="st-hero-notes">
            <span><ShieldCheck size={13} aria-hidden="true" /> Free full access</span>
            <span><Sparkles size={13} aria-hidden="true" /> Solana mainnet, finalized data</span>
            <span><Fingerprint size={13} aria-hidden="true" /> {cases.length} public case files</span>
          </div>
        </section>

        <section className="st-section" aria-labelledby="launcher-apps-title">
          <div className="st-section-head">
            <h2 id="launcher-apps-title">Applications</h2>
            <p>{isLoadingAuth ? 'Loading your workspace…' : user ? 'Signed in · full investigation access' : 'Sign in to trace, save and publish'}</p>
          </div>
          <div className="st-grid">
            {visibleModules(user).map(module => <Link key={module.id} to={module.to} className="st-module">
              <AppModuleIcon module={module} locked={module.auth && !user} />
              <span className="st-module-label">{module.name}</span>
              <span className="st-module-desc">{module.description}</span>
            </Link>)}
          </div>
        </section>
      </div>

      <aside className="st-home-rail" aria-label="Updates, recent investigations and shortcuts">
        <WhatsNew />

        {user && <RecentInvestigations userId={user.id} />}

        <section className="st-section" aria-labelledby="launcher-explore-title">
          <div className="st-section-head">
            <h2 id="launcher-explore-title">Explore SolTrace</h2>
            <Link to="/case-files">All case files</Link>
          </div>
          <div className="st-explore">
            {cases.map(item => <Link key={item.id} to={item.to} className="st-card">
              <span className="st-card-tag">Case {item.id} · {item.meta}</span>
              <strong>{item.name}</strong>
              <p>{caseDescriptions[item.id]}</p>
              <span className="st-card-cta">Open dossier</span>
            </Link>)}
            <Link to="/knowledge" className="st-card">
              <span className="st-card-tag">Learning center</span>
              <strong>Blockchain fundamentals</strong>
              <p>Interactive lessons on Bitcoin, Ethereum, Solana, stablecoins and cross-chain mechanics.</p>
              <span className="st-card-cta"><BookOpen size={12} aria-hidden="true" /> Open knowledge base</span>
            </Link>
            <Link to="/token" className="st-card">
              <span className="st-card-tag">$TRACE</span>
              <strong>Token and live market</strong>
              <p>The official token overview, live DEXTools chart, contract links and the published roadmap.</p>
              <span className="st-card-cta">View token</span>
            </Link>
            <Link to="/roadmap" className="st-card">
              <span className="st-card-tag">Roadmap</span>
              <strong>What is live and what is next</strong>
              <p>Every shipped milestone and what is in build next, from bridge coverage to token funding clusters.</p>
              <span className="st-card-cta"><Milestone size={12} aria-hidden="true" /> Read roadmap</span>
            </Link>
          </div>
        </section>
      </aside>
    </div>

    <p className="st-footnote st-home-foot">
      SolTrace reads finalized Solana transactions through Helius. An association in a transaction does not establish ownership of a wallet, and reported case figures are not live balances.
    </p>
  </>;
}