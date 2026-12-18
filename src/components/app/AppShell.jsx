import { useEffect, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import GlobalTopBar from '@/components/app/GlobalTopBar';
import TokenBanner from '@/components/app/TokenBanner';
import ModuleNavigation from '@/components/app/ModuleNavigation';
import CommandPalette from '@/components/app/CommandPalette';
import DocumentToolbar from '@/components/app/DocumentToolbar';
import HistoricalPriceBadge from '@/components/trace/financial/HistoricalPriceBadge';
import { moduleForPath } from '@/components/app/modules';
import { useGrokBot } from '@/components/grok/GrokBotProvider';
import { useFeedback } from '@/components/feedback/FeedbackProvider';
import '@/components/workspace/workspace.css';
import '@/components/workspace/cad.css';
import '@/components/workspace/documents.css';
import '@/components/workspace/evidence.css';
import '@/components/workspace/graphics.css';
import '@/components/workspace/document.css';
import '@/components/app/app.css';
import '@/components/app/workstation.css';

// An open investigation is a workstation, not a document page: it owns its own
// single-viewport frame, so the shell gives it one chrome row and nothing else.
// A published investigation is the same workstation, opened read-only.
const isWorkstation = pathname => /^\/(trace|shared-investigations)\/[^/]+\/?$/.test(pathname);

export default function AppShell({ children }) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const hash = useRouterState({ select: state => state.location.hash });
  const [commandOpen, setCommandOpen] = useState(false);
  const grokBot = useGrokBot();
  const feedback = useFeedback();
  const module = moduleForPath(pathname);
  const workstation = isWorkstation(pathname);
  const documentView = /^\/(case-file|wlfi|shared)\//.test(pathname) || workstation;

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return <div className="st-app" data-mode={workstation ? 'workstation' : undefined}>
    {!workstation && <TokenBanner />}
    <GlobalTopBar
      module={workstation ? null : module}
      workstation={workstation}
      tokenMenu={workstation
        ? <details className="st-token-pop">
          <summary aria-label="Token contract and community links">$TRACE</summary>
          <div className="st-token-pop-body"><TokenBanner /></div>
        </details>
        : null}
      onOpenCommand={() => setCommandOpen(true)}
      onOpenGrokBot={grokBot.openGuide}
      onOpenFeedback={() => feedback.open()}
    />
    {module && !workstation && <ModuleNavigation module={module} />}
    <main className={workstation ? 'st-main st-main--ws' : 'st-main'}>
      {documentView && !workstation && <DocumentToolbar />}
      {!workstation && !/^\/trace\/?$/.test(pathname) && <div className="px-4 pt-3 sm:px-6"><HistoricalPriceBadge /></div>}
      <div className={workstation ? 'st-doc ws st-doc--ws' : 'st-doc ws'}>{children}</div>
    </main>
    <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
  </div>;
}