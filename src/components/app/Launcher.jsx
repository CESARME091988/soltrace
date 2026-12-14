import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Fingerprint, Radar, ShieldCheck, Sparkles } from 'lucide-react';
import AppModuleIcon from '@/components/app/AppModuleIcon';
import { visibleModules } from '@/components/app/modules';
import { cases } from '@/components/workspace/tree-data';
import WhatsNew from '@/components/app/WhatsNew';
import { useAuth } from '@/lib/AuthContext';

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

      <aside className="st-home-rail" aria-label="What is new in the trace document">
        <WhatsNew />
      </aside>
    </div>

    <p className="st-footnote st-home-foot">
      SolTrace reads finalized Solana transactions through Helius. An association in a transaction does not establish ownership of a wallet, and reported case figures are not live balances. Historical USD values are informational only. <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer">Price data by CoinGecko</a>.
    </p>
  </>;
}