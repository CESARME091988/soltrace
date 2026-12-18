import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import ActiveInvestigation from '@/components/trace/ActiveInvestigation';
import InvestigationWorkspace from '@/components/trace/workspace/InvestigationWorkspace';
import { captureStatus, sameContext } from '@/lib/workspace-state';
import { traceMetrics } from '@/lib/trace-metrics';
import { bridgeHops } from '@/lib/bridge-hops';
import { poisoning, withoutRows } from '@/lib/trace-insights';
import useLabelBook from '@/hooks/useLabelBook';
import useAvailableHeight from '@/hooks/useAvailableHeight';
import { exportPublishedPricedCsv, listPublishedPriced } from '@/lib/published-investigations';
import '@/components/trace/stage.css';

// A published investigation opens exactly like a reopened saved one: the same
// workstation, the same network, the same modules and the same TRACE panel. It
// has no capture of its own, so nothing here retrieves, resumes or writes: the
// frozen pages are the whole record, and every figure is derived from them.
export default function PublishedRun({ investigation, view, priced: published = null }) {
  const navigate = useNavigate();
  const { labelFor } = useLabelBook();
  // A reopened saved investigation starts in the workspace, so a published one
  // does too, with the visualization one click away.
  const [stage, setStage] = useState('workspace');
  const [focusModule, setFocusModule] = useState(null);
  // Each request for the printable report is its own event, so asking twice
  // from the environment still opens it.
  const [documentRequest, setDocumentRequest] = useState(0);
  // Pricing is published by the report once, exactly as in a live run, so the
  // environment, the strip and the document can never disagree about it.
  const [priced, setPriced] = useState(null);
  // The report publishes how many exits carry a resolved destination, so the
  // results page states that count instead of a zero.
  const [destinations, setDestinations] = useState(null);
  const publishDestinations = useCallback(next => setDestinations(previous => (sameContext(previous, next) ? previous : next)), []);
  const ref = useRef(null);
  const stageRef = useRef(null);
  useAvailableHeight(stageRef);

  const pages = view?.pages ?? 0;
  // The same cleaned scope and the same metric contract the live run uses, so a
  // counterparty is counted here as it was counted when the trace was saved.
  const bridgeRecords = useMemo(() => {
    const hidden = poisoning(view).hidden;
    return bridgeHops(withoutRows(view, hidden), { hidden });
  }, [view]);
  const metrics = useMemo(() => {
    const poisoned = poisoning(view);
    const clean = poisoned.hidden?.size ? withoutRows(view, poisoned.hidden) : view;
    return { ...traceMetrics(clean, { bridged: bridgeRecords }), transactions: new Set((view?.rows ?? []).map(row => row.sig).filter(Boolean)).size, excluded: poisoned.attempts.length };
  }, [view, bridgeRecords]);
  const liveMetrics = useMemo(() => (destinations
    ? { ...metrics, bridgeTransfers: destinations.detected, bridgeResolved: destinations.resolved }
    : metrics), [metrics, destinations]);

  const name = investigation.name || 'Published investigation';
  const exploring = stage === 'workspace' || stage === 'document';
  const capture = captureStatus({ pages });
  const checkpoint = { state: 'saved', text: `${pages} ${pages === 1 ? 'page' : 'pages'} published` };
  const reportProps = {
    reportRef: ref,
    view,
    name,
    busy: false,
    wait: false,
    canResume: false,
    pdfAllowed: investigation.tier === 'full',
    tier: investigation.tier,
    readOnly: true,
    // The published pricing travels with the pages, so no request is made for it.
    value: published ?? null,
    // The priced table reads the publication, never the owner's investigation.
    pricedApi: { list: listPublishedPriced, exportCsv: exportPublishedPricedCsv, scope: { id: investigation.id } },
  };
  const openModule = moduleId => { setFocusModule(moduleId); setStage('workspace'); };
  const openDocument = () => { setDocumentRequest(value => value + 1); setStage('workspace'); };

  return <div className="trace-stage" ref={stageRef}>
    <div className="trace-stage-layer" data-stage="capture" data-active={!exploring} aria-hidden={exploring || undefined}>
      <ActiveInvestigation view={view} name={name} busy={false} wait={false} canResume={false} metrics={liveMetrics}
        priced={priced} capture={capture} checkpoint={checkpoint} labelFor={labelFor}
        onModule={openModule}
        onExplore={() => setStage('workspace')} onFullReport={openDocument} onStartAnother={() => navigate({ to: '/trace' })}/>
    </div>
    <div className="trace-stage-layer" data-stage="workspace" data-active={exploring} aria-hidden={!exploring || undefined}>
      <InvestigationWorkspace view={view} name={name} metrics={metrics} capture={capture} checkpoint={checkpoint}
        busy={false} wait={false} canResume={false} priced={priced} onPriced={setPriced} onDestinations={publishDestinations}
        reportProps={reportProps} focusModule={focusModule} documentRequest={documentRequest} readOnly
        onReturnToVisualization={() => setStage('capture')} onStartAnother={() => navigate({ to: '/trace' })}/>
    </div>
  </div>;
}