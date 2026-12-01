import { Link } from '@tanstack/react-router';
import { ArrowUpRight, FolderOpen, Network, Radar } from 'lucide-react';
import HomeMindMap from '@/components/report/HomeMindMap';
import '@/components/report/start.css';

const cases = [
  { id: '001', title: 'Binance breach', to: '/case-file/binance', opened: '29 Oct 2026', chain: 'Solana', description: 'Breach timeline, cross-chain fund flows, Solana transfers and recovery status.' },
  { id: '002', title: 'WLFI on Solana', to: '/wlfi', opened: '1 Sep 2025', chain: 'Solana', description: 'The Solana mint against the Ethereum market, then the open Solana trace.' },
];

export default function CaseFileIndex() {
  return <section className="scene" id="case-file" aria-labelledby="case-file-title">
    <div className="rwrap start">
      <header className="start-head">
        <div>
          <small>WORKSPACE / START</small>
          <h1 id="case-file-title">Investigation workspace</h1>
          <p>SolTrace is a free tool for investigating Solana wallets. Trace where funds came from and where they went, inspect every transfer on the map, and save or share the case.</p>
        </div>
        <div className="start-actions">
          <Link to="/trace" className="action"><Radar size={15} aria-hidden="true" /> Trace a wallet</Link>
          <Link to="/knowledge" className="start-quiet">Knowledge base</Link>
          <Link to="/roadmap" className="start-quiet">SolTrace Coin roadmap</Link>
        </div>
      </header>

      <div className="start-grid">
        <div className="start-col">
          <div className="start-panel">
            <div className="start-panel-head">
              <span><FolderOpen size={13} aria-hidden="true" /> Case files</span>
              <span className="start-panel-count">{cases.length} open</span>
            </div>
            <ul className="start-cases">
              {cases.map(item => <li key={item.id}>
                <Link to={item.to} className="start-case">
                  <span className="start-case-id">{item.id}</span>
                  <span className="start-case-body">
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </span>
                  <span className="start-case-meta">{item.chain}<br />{item.opened}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>)}
            </ul>
          </div>
          <div className="start-notes">
            <div className="start-note"><small>TRACE</small><p>Any Solana address, one to five hops deep.</p></div>
            <div className="start-note"><small>INSPECT</small><p>Wallets and transfers open beside the map, never over it.</p></div>
            <div className="start-note"><small>SAVE</small><p>Resume a case later, or publish it for other investigators.</p></div>
          </div>
        </div>
        <aside className="start-col">
          <div className="start-panel start-panel-map cad-graphic cad-wallet-preview">
            <div className="start-panel-head">
              <span><Network size={13} aria-hidden="true" /> Wallet map</span>
              <span className="start-panel-count">Live render</span>
            </div>
            <HomeMindMap />
          </div>
        </aside>
      </div>
    </div>
  </section>;
}