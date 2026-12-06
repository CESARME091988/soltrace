import { useEffect } from 'react';
import { createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router';
import CaseFileIndex from '@/components/report/CaseFileIndex';
import TraceSceneLink from '@/components/report/TraceSceneLink';
import TraceChart from '@/components/report/TraceChart';

import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';
import '@/components/nav/scenes.css';
import '@/components/report/final-scenes.css';

export const Route = createFileRoute('/')({
  head: () => soltracePageMeta('SolTrace | Solana wallet investigations', 'Trace Solana wallets and explore the Binance breach and WLFI example investigations in Case File.', { path: '/' }),
  component: Report,
});

function Report() {
  const hash = useRouterState({ select: state => state.location.hash });
  const navigate = useNavigate();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('report-scenes');
    return () => root.classList.remove('report-scenes');
  }, []);
  useEffect(() => {
    const id = hash?.replace(/^#/, '');
    if (id === 'roadmap') { void navigate({ to: '/roadmap', replace: true }); return; }
    if (['holdings', 'history', 'counterparties', 'transfers'].includes(id)) {
      void navigate({ to: '/case-file/binance', hash: id, replace: true });
    } else if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash, navigate]);
  return <div className="report">
    <main className="scenes">
      {hash!=='roadmap'&&<CaseFileIndex />}
      {hash!=='roadmap'&&<section className="scene final-scene" id="trace-chart" aria-labelledby="trace-chart-title"><div className="rwrap trace-chart-content">
        <small>LIVE MARKET</small><h2 id="trace-chart-title">Live $TRACE Chart</h2>
        <TraceChart />
      </div></section>}
      {hash!=='roadmap'&&<section className="scene final-scene" id="investigate" aria-labelledby="investigate-title"><div className="rwrap final-scene-content closing-content">
        <small>INVESTIGATE</small><h2 id="investigate-title">Inspect a Solana wallet</h2>
        <TraceSceneLink />
      </div></section>}

    </main>
  </div>;
}