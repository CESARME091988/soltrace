import {useEffect,useState} from 'react';
const targets={'3D':'[data-command="orbit"]',Flow:'[data-command="flow"]',Pause:'[data-command="pause"],svg:has(animateMotion)',Evidence:'[data-command="evidence"]',Share:'[data-command="share"]',Export:'[data-command="export"]'};
function graphInView(root){
 const graphs=[...root.querySelectorAll('.neuron-view')];
 if(graphs.length<2)return graphs[0];
 const view=root.getBoundingClientRect();
 for(const graph of graphs){const box=graph.getBoundingClientRect();if(Math.min(box.bottom,view.bottom)-Math.max(box.top,view.top)>Math.min(90,box.height/2))return graph;}
 return graphs[0];
}
export default function useDocumentTools(ref,path,tree){
 const [sheetZoom,setSheetZoom]=useState(100),[camera,setCamera]=useState(100),[pan,setPan]=useState(false),[caps,setCaps]=useState({}),[last,setLast]=useState('Select');
 useEffect(()=>{setSheetZoom(100);setPan(false);setLast('Select')},[path]);
 useEffect(()=>{const root=ref.current;if(!root)return;let orbit;
  const measure=()=>setCamera(Number(orbit?.dataset.zoom)||100);
  const cameraWatch=new MutationObserver(measure);
  const trackGraph=()=>{const graph=graphInView(root);if(graph===orbit)return;orbit=graph;cameraWatch.disconnect();if(orbit)cameraWatch.observe(orbit,{attributes:true,attributeFilter:['data-zoom']});measure()};
  const sync=()=>{const next=Object.fromEntries(Object.entries(targets).map(([k,s])=>{const el=root.querySelector(s);return [k,!!el&&!el.disabled]}));setCaps(old=>Object.keys(next).every(k=>next[k]===old[k])?old:next);trackGraph()};
  sync();const watch=new MutationObserver(sync);watch.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});root.addEventListener('scroll',trackGraph,{passive:true});
  return ()=>{watch.disconnect();cameraWatch.disconnect();root.removeEventListener('scroll',trackGraph)}},[ref]);
 function run(name){const root=ref.current;if(!root)return;const orbit=graphInView(root);
  if(name==='Tree'){tree();return}if(name==='Full screen'){const graphFullscreen=orbit?.closest('.solana-network-frame')?.querySelector('[data-command="graph-fullscreen"]:enabled');if(graphFullscreen)graphFullscreen.click();else if(document.fullscreenElement)document.exitFullscreen();else root.parentElement.requestFullscreen?.();return}
  if(name.startsWith('Zoom ')){const up=name==='Zoom in';if(orbit)orbit.dispatchEvent(new CustomEvent('cad-camera',{detail:up?'in':'out'}));else setSheetZoom(z=>Math.max(50,Math.min(200,z+(up?10:-10))))}
  if(name==='Pan')setPan(v=>!v);
  if(name==='Fit view'||name==='Reset'){setSheetZoom(100);setPan(false);if(name==='Reset'||!orbit)root.scrollTo(0,0);if(orbit)orbit.dispatchEvent(new CustomEvent('cad-camera',{detail:'fit'}));else root.querySelector('[data-command="fit"]')?.click()}
  if(targets[name]){const el=(name==='Pause'||name==='3D'||name==='Flow'?orbit?.querySelector(targets[name]):null)||root.querySelector(targets[name]);if(el?.tagName==='VIDEO'){if(el.paused)void el.play();else el.pause()}else if(el?.localName==='svg'){const pause=!el.animationsPaused();root.querySelectorAll('svg:has(animateMotion)').forEach(s=>pause?s.pauseAnimations():s.unpauseAnimations())}else el?.click()}
  setLast(name==='Reset'?'Select':name);
 }
 function drag(e){if(!pan||e.button!==0||e.target.closest('button,a,input,select,textarea,.neuron-view'))return;const root=ref.current;let x=e.clientX,y=e.clientY;root.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();const move=ev=>{root.scrollBy({left:x-ev.clientX,top:y-ev.clientY,behavior:'instant'});x=ev.clientX;y=ev.clientY};const end=()=>{root.removeEventListener('pointermove',move);root.removeEventListener('lostpointercapture',end)};root.addEventListener('pointermove',move);root.addEventListener('lostpointercapture',end)}
 return {run,sheetZoom,zoom:Math.round(sheetZoom*camera/100),pan,drag,caps,last};
}