import {useState} from 'react';
import {useNavigate} from '@tanstack/react-router';
import NeuronGraph from '@/components/neuron/NeuronGraph';

const clusters = [
  [['WLFI mint', 'object'], ['WLFI token accounts', 'object'], ['WLFI holders', 'object']],
  [['WLFI contract', 'markets'], ['Blacklist function', 'timeline'], ['Sun’s holdings (allegation)', 'timeline'], ['Strategic Reserve ETH sale', 'markets']],
  [['USD1 mint', 'object'], ['USD1 token accounts', 'object']],
];
const offsets=[[0,-.02],[-.32,.62],[.3,.96],[.34,-.78]];
const nodes=clusters.flatMap((group,g)=>group.map(([label,chapter],i)=>({id:label,data:{label,chapter,hub:i===0,calloutLabel:i===0?['Solana · WLFI mint','Ethereum · WLFI token','USD1 mint'][g]:label,xyz:[(g-1)*1.32+offsets[i][0],offsets[i][1]+.12*Math.sin(g*2),.06*Math.sin(i)]}})));
const groups = clusters.map(group => group.map(([label]) => label));
const edges = groups.flatMap(([source, ...leaves]) => leaves.filter(target => target !== 'Strategic Reserve ETH sale').map(target => ({ id: `${source}:${target}`, source, target })));

export default function WlfiMap({ mode, evidenceOpen }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);
  return <NeuronGraph className="neuron-wlfi" label="WLFI and USD1 relationship map" caption="Relationships only · No transfer from the Ethereum ETH sale to the Solana mint is established"
    nodes={nodes} edges={edges} groups={groups} directed={false} mode={mode} selectedNode={evidenceOpen ? selected : null}
    onNode={(_, node) => { setSelected(node.id); void navigate({ to: '/wlfi', hash: node.data.chapter }); }} />;
}