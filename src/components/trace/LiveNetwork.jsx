import NetworkStage from '@/components/trace/network/NetworkStage';

// The persistent intelligence environment of an investigation. The network is
// rendered from the normalized graph the adapter produced, so every node is a
// retrieved counterparty and every edge an observed direction. The environment is
// never replaced because the data finished: the capture lifecycle and the visual
// lifecycle are separate.
//
// The selection is owned by the stage around it, so the intelligence panel and the
// canvas always describe the same wallet.
export default function LiveNetwork({ graph, running = false, selected = null, onSelect }) {
  return <NetworkStage graph={graph} running={running} selected={selected} onSelect={onSelect}/>;
}