import { Lock } from 'lucide-react';
import { accents } from '@/components/app/modules';

export default function AppModuleIcon({ module, locked = false }) {
  const accent = accents[module.accent] ?? accents.emerald;
  const Icon = module.icon;
  return <span
    className="st-tile"
    style={{ '--tile-from': accent.from, '--tile-to': accent.to, '--tile-glow': accent.glow, '--tile-ink': accent.ink }}
    aria-hidden="true"
  >
    <Icon />
    {locked && <span className="st-tile-lock"><Lock size={9} /></span>}
  </span>;
}