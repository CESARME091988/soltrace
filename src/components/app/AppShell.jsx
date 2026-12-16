import { useEffect, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import GlobalTopBar from '@/components/app/GlobalTopBar';
import TokenBanner from '@/components/app/TokenBanner';
import ModuleNavigation from '@/components/app/ModuleNavigation';
import CommandPalette from '@/components/app/CommandPalette';
import DocumentToolbar from '@/components/app/DocumentToolbar';
import { moduleForPath } from '@/components/app/modules';
import { useGrokBot } from '@/components/grok/GrokBotProvider';
import { useFeedback } from '@/components/feedback/FeedbackProvider';
import TraceGuideProvider from '@/components/trace-guide/TraceGuideProvider';
import TraceDock from '@/components/trace-guide/TraceDock';
import '@/components/trace-guide/trace-guide.css';
import '@/components/workspace/workspace.css';
import '@/components/workspace/cad.css';
import '@/components/workspace/documents.css';
import '@/components/workspace/evidence.css';
import '@/components/workspace/graphics.css';
import '@/components/workspace/document.css';
import '@/components/app/app.css';

export default function AppShell({ children }) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const hash = useRouterState({ select: state => state.location.hash });
  const [commandOpen, setCommandOpen] = useState(false);
  const grokBot = useGrokBot();
  const feedback = useFeedback();
  const module = moduleForPath(pathname);
  const documentView = /^\/(case-file|wlfi|shared)\//.test(pathname) || /^\/trace\/[^/]+$/.test(pathname);

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return <TraceGuideProvider>
    <div className="st-app">
      <TokenBanner />
      <GlobalTopBar module={module} onOpenCommand={() => setCommandOpen(true)} onOpenGrokBot={grokBot.openGuide} onOpenFeedback={() => feedback.open()} />
      {module && <ModuleNavigation module={module} />}
      <main className="st-main" data-doc-tools={documentView ? 'true' : undefined}>
        {documentView && <DocumentToolbar />}
        <div className="st-doc ws">{children}</div>
      </main>
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
      <TraceDock />
    </div>
  </TraceGuideProvider>;
}