import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { nodes, edges } from '@/lib/home-mind-map';

const project = ({ x, y }) => [250 + x * 85, 139 - y * 74];

export default function HomeMindMap() {
  const [flat,setFlat]=useState(false);
  const host = useRef(null);
  const paused = useRef(false);
  const [motion, setMotion] = useState({ ready: false, reduced: false, paused: false });
  useEffect(() => {
    const surface = host.current;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true, visible = false, frame, scene, time = 0, previous;
    const updatePreference = () => setMotion(value => ({ ...value, reduced: preference.matches }));
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    const tick = now => {
      if (visible && !paused.current && !preference.matches && !document.hidden) {
        time += previous == null ? 0 : Math.min((now - previous) / 1000, 0.05);
        scene.draw(time);
        previous = now;
      } else previous = undefined;
      frame = requestAnimationFrame(tick);
    };
    const fallback = () => { cancelAnimationFrame(frame); setMotion(value => ({ ...value, ready: false })); };
    updatePreference();
    preference.addEventListener('change', updatePreference);
    observer.observe(surface);
    import('@/lib/home-mind-map-renderer').then(({ mountMindMap }) => {
      if (!active) return;
      scene = mountMindMap(surface);
      scene.canvas.addEventListener('webglcontextlost', fallback);
      setMotion(value => ({ ...value, ready: true }));
      frame = requestAnimationFrame(tick);
    }).catch(() => { if (active) fallback(); });
    return () => {
      active = false;
      observer.disconnect();
      preference.removeEventListener('change', updatePreference);
      cancelAnimationFrame(frame);
      scene?.canvas.removeEventListener('webglcontextlost', fallback);
      scene?.dispose();
    };
  }, []);
  return <figure className="overflow-hidden rounded-lg border bg-card text-primary">
    <div className="relative aspect-[2/1] min-h-40 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.1),transparent_72%)]" aria-hidden="true">
      <button hidden data-command="orbit" disabled={!motion.ready} onClick={()=>setFlat(false)}/><button hidden data-command="flow" onClick={()=>setFlat(true)}/>
      <svg viewBox="0 0 500 250" className={`absolute inset-0 size-full ${motion.ready && !flat ? 'invisible' : ''}`}>
        {edges.map(([a, b]) => { const [x1, y1] = project(nodes[a]); const [x2, y2] = project(nodes[b]); return <path key={`${a}-${b}`} d={`M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 14} ${x2} ${y2}`} fill="none" stroke="currentColor" opacity=".35"/>; })}
        {nodes.map((node, i) => { const [cx, cy] = project(node); return <circle key={i} cx={cx} cy={cy} r={[8, 5, 3, 1.7][node.hop]} fill="currentColor" opacity={node.hop === 3 ? 0.55 : 1}/>; })}
      </svg>
      <div ref={host} className={flat?'absolute inset-0 invisible':'absolute inset-0'} />
    </div>
    <figcaption className="flex min-h-11 items-center justify-between gap-2 border-t px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wide sm:px-4">
      <span>Starting wallet → Transaction paths → Connected wallets</span>
      {motion.ready && !flat && !motion.reduced && <button data-command="pause" type="button" className="shrink-0 rounded p-1" aria-label={motion.paused ? 'Play animation' : 'Pause animation'} onClick={() => { paused.current = !paused.current; setMotion(value => ({ ...value, paused: paused.current })); }}>{motion.paused ? <Play size={16} /> : <Pause size={16} />}</button>}
    </figcaption>
  </figure>;
}