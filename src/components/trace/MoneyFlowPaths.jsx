import { compactUsd, shortAddr } from '@/lib/money-flow';
import { usd } from '@/lib/money-format';

const duration = (start, end) => {
  if (!start || !end || end <= start) return 'single moment';
  const total = end - start;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts = [];
  if (hours) parts.push(`${hours} h`);
  if (minutes) parts.push(`${minutes} min`);
  if (!hours && seconds) parts.push(`${seconds} s`);
  return parts.length ? parts.join(' ') : 'under a second';
};
const startUtc = start => (start ? `${new Date(start * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '');

// The five biggest value paths from the subject to where the money stopped.
export default function MoneyFlowPaths({ paths, onPick, active, minUsd = 0 }) {
  if (!paths?.length) {
    if (!(minUsd > 0)) return null;
    return <section className="mf-paths" aria-label="Top paths">
      <header><h4>Top paths</h4><span>Biggest value routes to a final destination</span></header>
      <p className="mf-hint">No path reaches {usd(minUsd)}.</p>
    </section>;
  }
  return <section className="mf-paths" aria-label="Top paths">
    <header>
      <h4>Top paths</h4>
      <span>Biggest value routes to a final destination</span>
    </header>
    <ol>
      {paths.map(path => <li key={path.id}>
        <button type="button" data-active={active === path.id} onClick={() => onPick(path)}>
          <span className="mf-path-usd">{compactUsd(path.usd)}</span>
          <span className="mf-path-hops">
            {path.hops} hop{path.hops === 1 ? '' : 's'} · {duration(path.start, path.end)}
            {path.start ? ` · from ${startUtc(path.start)}` : ''}
          </span>
          <span className="mf-path-route">
            {path.nodeIds.slice(1).map(address => shortAddr(address)).join(' → ')}
          </span>
        </button>
      </li>)}
    </ol>
  </section>;
}