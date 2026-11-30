import { useEffect } from 'react';
import { createFileRoute, useRouterState } from '@tanstack/react-router';
import CaseHero from '@/components/report/CaseHero';
import CaseFilm from '@/components/report/CaseFilm';
import Timeline from '@/components/report/Timeline';
import DeepDive from '@/components/report/DeepDive';
import ChainScene from '@/components/report/ChainScene';
import RecoveryScene from '@/components/report/RecoveryScene';
import TraceSceneLink from '@/components/report/TraceSceneLink';
import RoadmapScene from '@/components/report/RoadmapScene';
import { alertUrl } from '@/components/report/data';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';
import '@/components/nav/scenes.css';
import '@/components/report/final-scenes.css';

export const Route = createFileRoute('/')({
  head: () => soltracePageMeta('Binance breach: case file 001 | SolTrace', 'An annotated report on the October 2026 Binance breach, with a timeline, network estimates and Solana fund flows.', { path: '/' }),
  component: Report,
});

function Report() {
  const hash = useRouterState({ select: state => state.location.hash });
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('report-scenes');
    return () => root.classList.remove('report-scenes');
  }, []);
  useEffect(() => {
    const id = hash?.replace(/^#/, '');
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash]);
  return <div className="report">
    <main className="scenes">
      <section className="scene" id="case-file"><CaseHero /></section>
      <CaseFilm id="001" />
      <section className="scene" id="timeline" aria-labelledby="timeline-title"><Timeline /></section>
      <section className="scene final-scene" id="network" aria-labelledby="network-title"><ChainScene /></section>
      <section className="scene" id="wallet" aria-labelledby="solana-scene-title"><DeepDive /></section>
      <section className="scene final-scene" id="status" aria-labelledby="status-title"><RecoveryScene /></section>
      <section className="scene final-scene" id="investigate" aria-labelledby="investigate-title"><div className="rwrap final-scene-content closing-content">
        <small>06 / INVESTIGATE</small><h2 id="investigate-title">Inspect a Solana wallet</h2>
        <TraceSceneLink />
        <footer><a href={alertUrl} target="_blank" rel="noreferrer">FBI alert · October 31, 2026 ↗</a><p>Public-information research only. The FBI advisory describes the attribution and a loss exceeding $6 billion. Detailed amounts and flows are estimates from the supplied brief, not independently verified live balances. Transaction-level signatures were not supplied; an association does not establish ownership.</p></footer>
      </div></section>
      <RoadmapScene />
    </main>
  </div>;
}