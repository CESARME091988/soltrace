import {useMemo,useState} from 'react';
import NeuronGraph from '@/components/neuron/NeuronGraph';
import TraceEdgePanel from '@/components/trace/TraceEdgePanel';
import Address from '@/components/Address';
import {traceInstrument} from '@/lib/trace-instrument';
export default function TraceInstrument({base,view,root=view.root,className='neuron-inline',label='Transfer network',onWallet,onRoute,selectedNode,selectedEdge,valueLabels=null,labelsOnHover=false,zone='utc',showInfra=true}){
 const graph=useMemo(()=>traceInstrument(base,root,view.rows,valueLabels,showInfra),[base,root,view.rows,valueLabels,showInfra]);
 const [scope,set]=useState(null);
 function pick(e,n){if(n.data.type==='wallet'&&onWallet){set(null);onWallet(e,n);return;}const members=new Set(n.data.members??[n.data.address??n.id]);set({id:n.id,node:n,records:n.data.records??view.rows.flatMap(t=>t.transfers.filter(f=>members.has(f.a)||members.has(f.b)).map(f=>({...f,t})))});}
 function route(e,edge){if(onRoute&&!edge.relation){set(null);onRoute(e,edge);return;}set({edge:edge.id,context:edge.relation,records:edge.data.transfers});}
 return <><NeuronGraph className={className} label={label} nodes={graph.nodes} edges={graph.edges} rootId={root} selectedNode={scope?scope.id??null:selectedNode} selectedEdge={scope?scope.edge??null:selectedEdge} onNode={pick} onEdge={route} labelsOnHover={labelsOnHover} commands/>
 {scope&&<aside className="instrument-inspector" aria-label="Selected graph evidence"><button type="button" onClick={()=>set(null)}>Close ×</button>{scope.node&&<><h3>{scope.node.data.type}</h3><Address address={scope.node.data.address??scope.node.id}/></>}{(scope.context||scope.node?.data.type==='program'||scope.node?.data.type==='mint')&&<p>Transfers in related transactions, not payments to this program or mint.</p>}<TraceEdgePanel key={scope.id??scope.edge} transfers={scope.records} zone={zone}/></aside>}</>;
}