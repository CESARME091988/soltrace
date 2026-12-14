import { graphActivate } from '@/components/neuron/NeuronSoma';

// Multiple fine strands describe one connection. They never introduce intermediate nodes.
export default function NeuronFilaments({edges,points,width,active,onEdge,labels,directed}) {
 const count=edges.length>120?3:edges.length>45?5:9;
 const pairs=new Set(edges.map(e=>`${e.source}>${e.target}`));
 const items=[];
 edges.forEach((edge,i)=>{
  const a=points.get(edge.source),b=points.get(edge.target);if(!a||!b)return;
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
  const bend=edge.returnPath?-Math.min(width*.22,len*.43):Math.min(width*.048,len*.16)*(pairs.has(`${edge.target}>${edge.source}`)?1:i%2?-1:1);
  const t=.59, u=1-t, w=3*u*u*t*.27+3*u*t*t*.7+t**3, offset=3*u*t*bend;
  const x=a.x+dx*w+nx*offset,y=a.y+dy*w+ny*offset,angle=Math.atan2(dy+ny*3*(1-2*t)*bend,dx+nx*3*(1-2*t)*bend)*180/Math.PI;
  items.push({edge,i,a,b,dx,dy,len,nx,ny,bend,x,y,angle});
 });
 // Label spots are handed out largest value first: a bigger connection keeps its
 // label, and a smaller one that would overlap it falls back to its hover title.
 const placed=[];
 const anchors=new Set();
 [...items].sort((p,q)=>(q.edge.weight??0)-(p.edge.weight??0)).forEach(item=>{
  if(!item.edge.label)return;
  if(placed.every(([px,py])=>Math.abs(px-item.x)>52||Math.abs(py-item.y)>13)){
   placed.push([item.x,item.y]);
   anchors.add(item.edge.id);
  }
 });
 return <g>{items.map(({edge,i,a,b,dx,dy,len,nx,ny,bend,x,y,angle})=>{
  const path=(s=0)=>`M${a.x},${a.y} C${a.x+dx*.27+nx*(bend+s)},${a.y+dy*.27+ny*(bend+s)} ${a.x+dx*.7+nx*(bend+s*.45)},${a.y+dy*.7+ny*(bend+s*.45)} ${b.x},${b.y}`;
  const chosen=active.has(edge.id),color=edge.color??(chosen?'#b8ffcf':'#9ad7ff');
  const label=edge.label||edge.ariaLabel||`${labels.get(edge.source)} to ${labels.get(edge.target)}`;
  // Value moved thickens the filament; a heavier connection is a larger amount.
  const weight=edge.weight??0;
  return <g key={edge.id} opacity={edge.weak ? .23 : 1}><title>{edge.ariaLabel||label}</title>
   <g fill="none" stroke={color} pointerEvents="none">{Array.from({length:count},(_,k)=><path key={k} d={path(((k/(count-1))-.5)*Math.min(60,len*.42))} strokeWidth={(chosen?.95:.65)*(1+weight*1.3)} opacity={chosen?.35:.24}/>)}<path d={path()} opacity={chosen?.94:.53} strokeWidth={(chosen?1.8:1)*(1+weight*1.6)}/></g>
   {directed&&!edge.relation&&len>22&&<path d="M-5,-3 L3,0 -5,3 -3,0Z" fill={color} transform={`translate(${x} ${y}) rotate(${angle})`}/>}
   {edge.label&&anchors.has(edge.id)&&<text className="instrument-edge-label" textAnchor="middle" x={x} y={y-7}>{edge.label}</text>}
   {onEdge&&<path className="neuron-edge-hit neuron-hit" d={path()} role="button" tabIndex={0} aria-label={label} onClick={e=>onEdge(e,edge)} onKeyDown={e=>graphActivate(e,ev=>onEdge(ev,edge))}/>}
  </g>;
 })}</g>;
}