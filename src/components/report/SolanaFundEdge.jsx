import { BaseEdge, getBezierPath } from '@xyflow/react';

export default function SolanaFundEdge({ id, data, markerEnd, interactionWidth, ...geometry }) {
  const [path, labelX, labelY] = getBezierPath(geometry);
  return <>
    <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={interactionWidth} label={geometry.label} labelX={labelX} labelY={labelY} className="solana-fund-edge" />
    <circle r="3" className="solana-fund-particle" aria-hidden="true">
      <animateMotion path={path} dur="5s" begin={`${-(data?.phase ?? (Number(id.split('-')[1]) || 0) % 5)}s`} repeatCount="indefinite" />
    </circle>
  </>;
}