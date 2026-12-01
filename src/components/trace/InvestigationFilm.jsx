import { useMemo } from 'react';
import NetworkScene from '@/components/report/NetworkScene';
import { traceSceneGraph } from '@/lib/trace-scene-graph';

export default function InvestigationFilm({ view }) {
  const graph = useMemo(() => traceSceneGraph(view), [view]);
  return <div className="my-4"><NetworkScene graph={graph} caption={graph.edges.length ? `3D transfer summary · ${graph.edges.length} observed paths · Green marks the starting wallet` : '3D transfer summary · No transfer paths in the loaded transactions'} /></div>;
}