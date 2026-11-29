import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';

export default function TraceSceneLink() {
  return <Link viewTransition className="action final-scene-cta" to="/trace">Trace Any Wallet <ArrowUpRight size={19} aria-hidden="true" /></Link>;
}