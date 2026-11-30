import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { getTracePass } from '@/lib/trace-history';
import { getShareCount } from '@/lib/share-server';
import { traceShare } from '@/lib/share-trace';
import { caseShare } from '@/lib/share-case';
import { reportKey, sharePayload } from '@/lib/share-schema';
import ShareActions from '@/components/share/ShareActions';
import PopularShares from '@/components/share/PopularShares';

export default function ShareComposer({ view, tier, node, merged, caseNode, completedTrace }) {
  const { user, isLoadingAuth } = useAuth();
  const pass = useQuery({ queryKey: ['trace-pass', user?.id], enabled: !view && !!user, queryFn: () => getTracePass() });
  const access = tier ?? pass.data?.tier ?? 'snapshot';
  const queryClient = useQueryClient();
  const report = useMemo(() => {
    if (!view) return caseShare(access, caseNode);
    const bridges = access === 'full' ? (node?.rows ?? view.rows).filter(row => row.bridgeCandidate).flatMap(row =>
      queryClient.getQueryData(['circle-transfer', row.sig])?.movements?.map(path => ({ ...path, signature: row.sig })) ?? []) : [];
    return sharePayload.parse(traceShare(view, access, node, merged, bridges));
  }, [view, access, node, merged, caseNode, queryClient]);
  const caseId = caseNode == null ? 'case-001' : `case-001-node-${caseNode}`;
  const saveCase = !view && (access === 'deep' || access === 'full');
  const needsPublication = !!view || saveCase;
  const identity = useQuery({ queryKey: ['share-identity', report], enabled: needsPublication, queryFn: () => reportKey(report) });
  const id = needsPublication ? identity.data : caseId;
  const count = useQuery({ queryKey: ['share-count', id], enabled: !!id, queryFn: () => getShareCount({ data: id }) });
  if ((!view && (isLoadingAuth || (!!user && pass.isPending))) || (!id && identity.isPending)) return <p role="status">Preparing your sharing options…</p>;
  if (!id) return <p role="alert">Could not prepare this share preview.</p>;
  const path = !needsPublication && caseNode == null ? '/case-file/binance' : `/shared/${id}`;
  return <>
    <div className="rounded-md border bg-card px-3 py-2" aria-live="polite"><strong>Share Stats:</strong> {count.isError ? 'Count unavailable' : count.isPending ? 'Loading…' : `${count.data} ${count.data === 1 ? 'share action' : 'share actions'}`} <span className="text-sm text-muted-foreground">(copies and downloads, not published posts)</span></div>
    <ShareActions key={id} id={id} report={report} caseReport={!view} path={path} publication={view ? { id, report } : saveCase ? { id, tier: access, node: caseNode ?? null } : null} full={access === 'full'} investigation={!!view && !node} completedTrace={completedTrace} onPublished={() => { void queryClient.invalidateQueries({ queryKey: ['shared-investigations', user?.id] }); }} refresh={() => { void count.refetch(); void queryClient.invalidateQueries({ queryKey: ['popular-shared-reports'] }); }}/>
    <PopularShares/>
  </>;
}