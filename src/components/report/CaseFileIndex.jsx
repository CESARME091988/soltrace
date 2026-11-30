import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';

const cases = [
  { id: '001', title: 'Binance breach', to: '/case-file/binance', description: 'Follow the breach timeline, cross-chain fund flows, Solana transfers, and recovery status.' },
  { id: '002', title: 'WLFI on Solana', to: '/wlfi', description: 'Compare the Solana mint and Ethereum markets, then review the timeline and the open Solana trace.' },
];

export default function CaseFileIndex() {
  return <section className="scene" id="case-file" aria-labelledby="case-file-title">
    <div className="rwrap">
      <p className="mb-6 max-w-2xl">SolTrace is a free tool for investigating Solana wallets. Trace where funds came from and where they went, explore transfers on an interactive map, and save or share your findings.</p>
      <small>SOLTRACE / EXAMPLE INVESTIGATIONS</small>
      <h1 id="case-file-title">Case File</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {cases.map(({ id, title, to, description }) => <Link key={id} to={to} className="group block rounded-lg border bg-card p-5 text-left hover:border-primary/50 sm:p-7">
          <small>CASE {id}</small>
          <div className="flex items-center justify-between gap-4">
            <h2 className="!my-2 text-foreground">{title}</h2>
            <ArrowUpRight className="shrink-0" size={20} aria-hidden="true" />
          </div>
          <p>{description}</p>
        </Link>)}
      </div>
    </div>
  </section>;
}