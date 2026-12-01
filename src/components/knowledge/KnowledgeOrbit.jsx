import { useEffect, useRef, useState } from 'react';
import { createKnowledgeScene } from '@/components/knowledge/createKnowledgeScene';

export default function KnowledgeOrbit({ topic, selected, onSelect, playing, onUnavailable }) {
  const host = useRef(null), labels = useRef([]), control = useRef({ yaw: 0.12, pitch: 0.12, drag: null });
  const current = useRef({ playing, selected });
  const [ready, setReady] = useState(false);
  useEffect(() => { current.current = { playing, selected }; }, [playing, selected]);
  useEffect(() => {
    const element = host.current;
    let model;
    try { model = createKnowledgeScene(element, topic); } catch { onUnavailable(); return; }
    const { renderer, camera, group, scene, positions, solids, signals, projection } = model;
    let width = 1, height = 1, frame, tick = 0, previous;
    const observer = new ResizeObserver(() => {
      width = Math.max(1, element.clientWidth); height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height); camera.aspect = width / height;
      camera.position.z = Math.max(12, (topic.nodes.length * 3.5) / Math.max(.5, camera.aspect));
      camera.updateProjectionMatrix();
    });
    const view=e=>{if(e.detail==='fit'){control.current.yaw=.12;control.current.pitch=.12;camera.zoom=1}else camera.zoom=Math.max(.4,Math.min(3,camera.zoom+(e.detail==='in'?.1:-.1)));camera.updateProjectionMatrix();element.dataset.zoom=Math.round(camera.zoom*100)};
    element.addEventListener('cad-camera',view);observer.observe(element); setReady(true);
    function draw(now) {
      if (previous != null && current.current.playing) tick += Math.min(48, now - previous);
      previous = now;
      group.rotation.set(control.current.pitch, control.current.yaw + Math.sin(tick / 3300) * .16, 0);
      solids.forEach((solid, i) => { solid.rotation.set(tick / 2700 + i, tick / 2300, 0); solid.scale.setScalar(i === current.current.selected ? 1.28 : 1); });
      signals.forEach(({ a, b, pulse }, i) => pulse.position.lerpVectors(a, b, .16 + ((tick / 1800 + i * .22) % 1) * .68));
      renderer.render(scene, camera);
      positions.forEach((point, i) => {
        projection.copy(point).applyMatrix4(group.matrixWorld).project(camera);
        if (labels.current[i]) { labels.current[i].style.left = `${(projection.x + 1) * width / 2}px`; labels.current[i].style.top = `${(1 - projection.y) * height / 2}px`; }
      });
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => { element.removeEventListener('cad-camera',view);observer.disconnect(); cancelAnimationFrame(frame); model.dispose(); };
  }, [topic, onUnavailable]);
  return <div ref={host} className="knowledge-viewport knowledge-orbit" style={{ color: topic.color }} onPointerDown={event => {
    if (event.target.closest('button') || event.button !== 0) return;
    control.current.drag = [event.clientX, event.clientY]; event.currentTarget.setPointerCapture(event.pointerId);
  }} onPointerMove={event => {
    const state = control.current; if (!state.drag) return;
    state.yaw += (event.clientX - state.drag[0]) * .009; state.pitch = Math.max(-.85, Math.min(.85, state.pitch + (event.clientY - state.drag[1]) * .009)); state.drag = [event.clientX, event.clientY];
  }} onLostPointerCapture={() => { control.current.drag = null; }}>
    {ready && topic.nodes.map(([label], i) => <button key={label} ref={element => { labels.current[i] = element; }} type="button" className="knowledge-pin" aria-label={label} aria-pressed={selected === i} onClick={() => onSelect(i)}>{i + 1}</button>)}
  </div>;
}