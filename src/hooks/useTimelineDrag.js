import { useRef } from 'react';

export default function useTimelineDrag(onStart, onDrop) {
  const gesture = useRef(null);
  const skipClick = useRef(false);

  function finish(event) {
    if (gesture.current?.id !== event.pointerId) return;
    const track = event.currentTarget;
    const { dragged, left } = gesture.current;
    gesture.current = null;
    if (!dragged) return;
    const current = track.scrollLeft;
    track.removeAttribute('data-dragging');
    if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
    onDrop(track, left, current);
  }

  return {
    onPointerDown(event) {
      skipClick.current = false;
      if (!event.isPrimary || event.button !== 0) return;
      onStart();
      // Touch uses the browser's native swiping and momentum.
      if (event.pointerType === 'touch') return;
      gesture.current = { id: event.pointerId, x: event.clientX, left: event.currentTarget.scrollLeft, dragged: false };
    },
    onPointerMove(event) {
      const drag = gesture.current;
      if (drag?.id !== event.pointerId) return;
      const delta = event.clientX - drag.x;
      if (!drag.dragged && Math.abs(delta) < 7) return;
      const track = event.currentTarget;
      if (!drag.dragged) {
        drag.dragged = true;
        skipClick.current = true;
        track.dataset.dragging = 'true';
        track.setPointerCapture(event.pointerId);
      }
      track.scrollTo({ left: drag.left - delta, behavior: 'instant' });
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onPointerLeave(event) { if (!gesture.current?.dragged) finish(event); },
    onClickCapture(event) {
      if (!skipClick.current || event.detail === 0) return;
      skipClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}