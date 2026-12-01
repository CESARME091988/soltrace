import {useEffect,useState} from 'react';
const targets={'3D':'[data-command="orbit"]',Flow:'[data-command="flow"]',Pause:'[data-command="pause"], .cad-graphic video,svg:has(animateMotion)',Evidence:'[data-command="evidence"]',Share:'[data-command="share"]',Export:'[data-command="export"]'};
export default function useDocumentTools(ref,path,tree){
 const [sheetZoom,setSheetZoom]=useState(100),[camera,setCamera]=useState(100),[pan,setPan]=useState(false),[caps,setCaps]=useState({}),[last,setLast]=useState('Select');
 useEffect(()=>{setSheetZoom(100);setPan(false);setLast('Select')},[path]);
 useEffect(()=>{const root=ref.current;if(!root)return;let map,orbit;
  const measure=()=>{const match=map?.style.transform.match(/scale\(([^)]+)\)/);setCamera(orbit?Number(orbit.dataset.zoom)||100:match?Math.round(Number(match[1])*100):100)};
  const cameraWatch=new MutationObserver(measure);
  const sync=()=>{const next=Object.fromEntries(Object.entries(targets).map(([k,s])=>{const el=root.querySelector(s);return [k,!!el&&!el.disabled]}));setCaps(old=>Object.keys(next).every(k=>next[k]===old[k])?old:next);
   const m=root.querySelector('.react-flow__viewport'),o=root.querySelector('.knowledge-orbit');if(m!==map||o!==orbit){map=m;orbit=o;cameraWatch.disconnect();if(map)cameraWatch.observe(map,{attributes:true,attributeFilter:['style']});if(orbit)cameraWatch.observe(orbit,{attributes:true,attributeFilter:['data-zoom']});measure()}};
  sync();const watch=new MutationObserver(sync);watch.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});return ()=>{watch.disconnect();cameraWatch.disconnect()}},[ref]);
 function run(name){const root=ref.current;if(!root)return;const orbit=root.querySelector('.knowledge-orbit');
  if(name==='Tree'){tree();return}if(name==='Full screen'){if(document.fullscreenElement)document.exitFullscreen();else root.parentElement.requestFullscreen?.();return}
  if(name.startsWith('Zoom ')){const up=name==='Zoom in',btn=root.querySelector('.react-flow__controls-zoom'+(up?'in':'out'));if(orbit)orbit.dispatchEvent(new CustomEvent('cad-camera',{detail:up?'in':'out'}));else if(btn)btn.click();else setSheetZoom(z=>Math.max(50,Math.min(200,z+(up?10:-10))))}
  if(name==='Pan')setPan(v=>!v);
  if(name==='Fit view'||name==='Reset'){setSheetZoom(100);setPan(false);root.scrollTo(0,0);orbit?.dispatchEvent(new CustomEvent('cad-camera',{detail:'fit'}));root.querySelector('[data-command="fit"],.react-flow__controls-fitview')?.click()}
  if(targets[name]){const el=root.querySelector(targets[name]);if(el?.tagName==='VIDEO'){if(el.paused)void el.play();else el.pause()}else if(el?.localName==='svg'){const pause=!el.animationsPaused();root.querySelectorAll('svg:has(animateMotion)').forEach(s=>pause?s.pauseAnimations():s.unpauseAnimations())}else el?.click()}
  setLast(name==='Reset'?'Select':name);
 }
 function drag(e){if(!pan||e.button!==0||e.target.closest('button,a,input,select,textarea,.react-flow,.knowledge-orbit'))return;const root=ref.current;let x=e.clientX,y=e.clientY;root.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();const move=ev=>{root.scrollBy({left:x-ev.clientX,top:y-ev.clientY,behavior:'instant'});x=ev.clientX;y=ev.clientY};const end=()=>{root.removeEventListener('pointermove',move);root.removeEventListener('lostpointercapture',end)};root.addEventListener('pointermove',move);root.addEventListener('lostpointercapture',end)}
 return {run,sheetZoom,zoom:Math.round(sheetZoom*camera/100),pan,drag,caps,last};
}