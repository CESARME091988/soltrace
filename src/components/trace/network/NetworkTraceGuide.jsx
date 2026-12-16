import { useRef } from 'react';
import useTraceEntity from '@/hooks/useTraceEntity';

// TRACE stays present beside the evidence it describes, using the same entity
// behaviour table as the homepage, the setup screen and the intelligence panel. It
// is the guide; the centre node is the wallet under investigation, and the two are
// never drawn as the same thing.
export default function NetworkTraceGuide({ active = false }) {
  const canvas = useRef(null);
  useTraceEntity(canvas, active ? 'focusing' : 'idle');
  return <div className="ns-guide" aria-hidden="true">
    <canvas ref={canvas}/>
    <span>TRACE</span>
  </div>;
}