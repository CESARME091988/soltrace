import { useEffect, useRef } from 'react';
import { createEntity } from '@/lib/trace-entity';

// Mounts the entity once and applies the state it is given. The canvas is read
// from the ref inside the effect, so a first render without one is harmless, and
// the controller is destroyed with the surface that owns it.
export default function useTraceEntity(canvasRef, state = 'idle') {
  const entity = useRef(null);
  useEffect(() => {
    const controller = createEntity(canvasRef.current);
    entity.current = controller;
    return () => {
      controller?.destroy();
      entity.current = null;
    };
  }, [canvasRef]);
  useEffect(() => { entity.current?.setState(state); }, [state]);
  return entity;
}