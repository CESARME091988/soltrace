import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

const project = ({ x, y }) => [250 + x * 96, 140 - y * 79];
const colors = ['#2f9e62', '#6d5bd0', '#6d5bd0', '#ffffff'];

export default function NetworkScene({ graph, caption, ribbon = false }) {
  const host = useRef(null);
  const paused = useRef(false);
  const flat = useRef(false);
  const [mode, setMode] = useState({ ready: false, flat: false, reduced: false, paused: false });
  useEffect(() => {
    const surface = host.current;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true, visible = false, frame, scene, time = 0, previous;
    const updatePreference = () => setMode(value => ({ ...value, reduced: preference.matches }));
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    const tick = now => {
      if (visible && !paused.current && !flat.current && !preference.matches && !document.hidden) {
        time += previous == null ? 0 : Math.min((now - previous) / 1000, .05);
        scene.draw(time); previous = now;
      } else previous = undefined;
      frame = requestAnimationFrame(tick);
    };
    const fallback = () => { cancelAnimationFrame(frame); setMode(value => ({ ...value, ready: false })); };
    updatePreference(); preference.addEventListener('change', updatePreference); observer.observe(surface);
    import('@/lib/home-mind-map-renderer').then(({ mountMindMap }) => {
      if (!active) return;
      scene = mountMindMap(surface, graph);
      scene.canvas.addEventListener('webglcontextlost', fallback);
      setMode(value => ({ ...value, ready: true })); frame = requestAnimationFrame(tick);
    }).catch(() => { if (active) fallback(); });
    return () => { active = false; observer.disconnect(); preference.removeEventListener('change', updatePreference); cancelAnimationFrame(frame); scene?.canvas.removeEventListener('webglcontextlost', fallback); scene?.dispose(); };
  }, [graph]);
  function setFlat(value) { flat.current = value; setMode(state => ({ ...state, flat: value })); }
  const show3D = mode.ready && !mode.flat;
  return <figure className="mind-map-sheet network-scene flex w-full min-w-0 flex-col overflow-hidden border">
    {ribbon && <><button type="button" hidden data-command="orbit" disabled={!mode.ready} onClick={() => setFlat(false)}/><button type="button" hidden data-command="flow" onClick={() => setFlat(true)}/></>}
    <div className="relative aspect-[5/3] min-h-40 grow" aria-hidden="true">
      <svg viewBox="0 0 500 280" className={`absolute inset-0 size-full ${show3D ? 'invisible' : ''}`}>
        {graph.edges.map(([a,b]) => { const [x,y] = project(graph.nodes[a]), [u,v] = project(graph.nodes[b]); return <path key={`${a}:${b}`} d={`M${x} ${y} Q${(x+u)/2} ${(y+v)/2-10} ${u} ${v}`} fill="none" stroke="#8b97a6" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>; })}
        {graph.nodes.map((node,i) => { const [cx,cy] = project(node); return <circle key={i} cx={cx} cy={cy} r={[10,7,5,4][node.hop]} fill={colors[node.hop]} stroke={node.hop === 3 ? '#c5ced8' : 'none'} vectorEffect="non-scaling-stroke"/>; })}
      </svg>
      <div ref={host} className={`absolute inset-0 ${show3D ? '' : 'invisible'}`} />
    </div>
    <figcaption className="flex min-h-11 items-center justify-between gap-2 border-t px-3 py-2 font-mono text-xs sm:px-4"><span>{caption}</span>{show3D && !mode.reduced && <button data-command="pause" type="button" className="shrink-0 rounded p-1" aria-label={mode.paused ? 'Play animation' : 'Pause animation'} onClick={() => { paused.current = !paused.current; setMode(value => ({ ...value, paused: paused.current })); }}>{mode.paused ? <Play size={16}/> : <Pause size={16}/>}</button>}</figcaption>
  </figure>;
}