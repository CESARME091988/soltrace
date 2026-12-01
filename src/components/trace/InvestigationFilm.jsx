import { useMemo } from 'react';
import NetworkScene from '@/components/report/NetworkScene';
import { traceSceneGraph } from '@/lib/trace-scene-graph';

export default function InvestigationFilm({ view }) {
  const graph = useMemo(() => traceSceneGraph(view), [view]);
  return <div className="my-4"><h3 className="mb-2 font-semibold">3D transfer summary</h3><NetworkScene graph={graph} caption={graph.edges.length ? `${graph.edges.length} observed paths shown · Green is the starting wallet` : 'No transfer paths in the loaded transactions.'} /></div>;
}