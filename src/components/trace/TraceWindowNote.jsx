import { windowLabel } from '@/lib/trace-window';

export default function TraceWindowNote({ value }) {
  const label = windowLabel(value);
  if (!label) return null;
  return <p className="trace-window-badge"><span>Filtered trace</span>{label}</p>;
}