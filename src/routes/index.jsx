import { useEffect } from 'react';
import { createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router';
import Launcher from '@/components/app/Launcher';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

export const Route = createFileRoute('/')({
  head: () => soltracePageMeta(
    'SolTrace | Solana wallet investigations',
    'Trace Solana wallets, inspect counterparties on an interactive network, and explore the Binance breach and WLFI case files in the SolTrace workspace.',
    { path: '/' },
  ),
  component: Home,
});

// Older deep links pointed at anchors of the previous homepage.
function Home() {
  const hash = useRouterState({ select: state => state.location.hash });
  const navigate = useNavigate();
  useEffect(() => {
    const id = hash?.replace(/^#/, '');
    if (id === 'roadmap') { void navigate({ to: '/roadmap', replace: true }); return; }
    if (['holdings', 'history', 'counterparties', 'transfers'].includes(id)) {
      void navigate({ to: '/case-file/binance', hash: id, replace: true });
    }
  }, [hash, navigate]);
  return <Launcher />;
}