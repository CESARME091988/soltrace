import SheetFlow from '@/components/workspace/SheetFlow';
import {caseNodes as nodes,caseEdges as edges} from '@/lib/case-instrument';
export default function CaseFlowCanvas({ selected, onSelect }) {
  return <SheetFlow aria-label="Reported Solana transfer network" nodes={nodes} edges={edges} rootId="0" selectedNode={String(selected)} onNodeClick={(_, node) => onSelect(Number(node.id))}/>;
}