import { useEffect, useRef, useState } from 'react';
import { createKnowledgeScene } from '@/components/knowledge/createKnowledgeScene';
import { observeFrameSize } from '@/lib/observe-frame-size';

export default function KnowledgeOrbit({ topic, selected, onSelect, playing, onUnavailable }) {
  const host = useRef(null), labels = useRef([]), control = useRef({ yaw: -.16, pitch: .16, drag: null, dirty: true });
  const current = useRef({ playing, selected });
  const [ready, setReady] = useState(false);
  useEffect(() => { current.current = { playing, selected }; control.current.dirty = true; }, [playing, selected]);
  useEffect(() => {
    const element = host.current, state = control.current;
    let model;
    try { model = createKnowledgeScene(element, topic); } catch { onUnavailable(); return; }
    const { renderer, camera, group, nodes, projection } = model;
    let width = 0, height = 0, frame, time = 0, previous, visible = false;
    const stopResize = observeFrameSize(element, contentRect => {
      ({ width, height } = contentRect);
      if (width > 0 && height > 0) model.fit(width, height);
      state.dirty = true;
    });
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; state.dirty = true; });
    const view = ({ detail }) => {
      if (detail === 'fit') { state.yaw = -.16; state.pitch = .16; camera.zoom = 1; }
      else camera.zoom = Math.min(3, Math.max(.4, camera.zoom + (detail === 'in' ? .1 : -.1)));
      camera.updateProjectionMatrix(); element.dataset.zoom = Math.round(camera.zoom * 100); state.dirty = true;
    };
    element.addEventListener('cad-camera', view); renderer.domElement.addEventListener('webglcontextlost', onUnavailable);
    visibility.observe(element); setReady(true);
    function draw(now) {
      const animate = visible && current.current.playing;
      if (animate && previous != null) time += Math.min(48, now - previous);
      previous = animate ? now : undefined;
      if (visible && width > 0 && height > 0 && (animate || state.dirty)) {
        group.rotation.set(state.pitch + Math.sin(time / 4200) * .08, state.yaw + Math.sin(time / 3400) * .21, 0);
        model.draw(time, current.current.selected);
        nodes.forEach(({ group: node }, i) => {
          const label = labels.current[i];
          if (!label) return;
          projection.copy(node.position).applyMatrix4(group.matrixWorld); projection.y += .57; projection.project(camera);
          label.style.left = `${(projection.x + 1) * width / 2}px`; label.style.top = `${(1 - projection.y) * height / 2}px`; label.style.visibility = 'visible';
        });
        state.dirty = false;
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => { element.removeEventListener('cad-camera', view); renderer.domElement.removeEventListener('webglcontextlost', onUnavailable); stopResize(); visibility.disconnect(); cancelAnimationFrame(frame); model.dispose(); };
  }, [topic, onUnavailable]);
  return <div ref={host} className="knowledge-viewport knowledge-orbit" onPointerDown={event => {
    if (event.target.closest('button') || event.button !== 0) return;
    control.current.drag = [event.clientX, event.clientY]; event.currentTarget.setPointerCapture(event.pointerId);
  }} onPointerMove={event => {
    const state = control.current; if (!state.drag) return;
    state.yaw = Math.max(-.67, Math.min(.67, state.yaw + (event.clientX - state.drag[0]) * .009));
    state.pitch = Math.max(-.48, Math.min(.48, state.pitch + (event.clientY - state.drag[1]) * .009));
    state.drag = [event.clientX, event.clientY]; state.dirty = true;
  }} onLostPointerCapture={() => { control.current.drag = null; }}>
    {ready && topic.nodes.map(([label], i) => <button key={label} ref={element => { labels.current[i] = element; if (element) control.current.dirty = true; }} type="button" className="knowledge-pin" aria-label={label} aria-pressed={selected === i} onClick={() => onSelect(i)}>{i + 1}</button>)}
  </div>;
}