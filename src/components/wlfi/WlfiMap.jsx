import {useState} from 'react';
import {useNavigate} from '@tanstack/react-router';
import NeuronGraph from '@/components/neuron/NeuronGraph';

const clusters = [
  [['WLFI mint', 'object'], ['WLFI token accounts', 'object'], ['WLFI holders', 'object']],
  [['WLFI contract', 'markets'], ['Blacklist function', 'timeline'], ['Sun’s holdings (allegation)', 'timeline'], ['Strategic Reserve ETH sale', 'markets']],
  [['USD1 mint', 'object'], ['USD1 token accounts', 'object']],
];
const nodes = clusters.flatMap(group => group.map(([label, chapter]) => ({ id: label, data: { label, chapter } })));
const groups = clusters.map(group => group.map(([label]) => label));
const edges = groups.flatMap(([source, ...leaves]) => leaves.filter(target => target !== 'Strategic Reserve ETH sale').map(target => ({ id: `${source}:${target}`, source, target })));

export default function WlfiMap({ mode, evidenceOpen }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);
  return <NeuronGraph className="neuron-wlfi" label="WLFI and USD1 relationship map" caption="Relationships only · No transfer from the Ethereum ETH sale to the Solana mint is established"
    nodes={nodes} edges={edges} groups={groups} directed={false} mode={mode} selectedNode={evidenceOpen ? selected : null}
    onNode={(_, node) => { setSelected(node.id); void navigate({ to: '/wlfi', hash: node.data.chapter }); }} />;
}