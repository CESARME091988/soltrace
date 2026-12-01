import SheetFlow from '@/components/workspace/SheetFlow';
import { caseConnections } from '@/lib/share-case';

const edges = caseConnections.map(([source, target]) => ({ id: `${source}-${target}`, source: String(source), target: String(target) }));
export default function CaseFlowCanvas({ rows, selected, onSelect }) {
  const nodes = rows.map(([label], index) => ({ id: String(index), data: { label } }));
  return <SheetFlow aria-label="Reported Solana transfer network" nodes={nodes} edges={edges} rootId="0" selectedNode={String(selected)} onNodeClick={(_, node) => onSelect(Number(node.id))}/>;
}