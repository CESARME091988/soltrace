import { compactUsd, shortAddr } from '@/lib/money-flow';

const span = (start, end) => {
  if (!start || !end || end <= start) return 'single moment';
  const hours = Math.round((end - start) / 3600);
  if (hours < 1) return 'under an hour';
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)} days`;
};

// The five biggest value paths from the subject to where the money stopped.
export default function MoneyFlowPaths({ paths, onPick, active }) {
  if (!paths?.length) return null;
  return <section className="mf-paths" aria-label="Top paths">
    <header>
      <h4>Top paths</h4>
      <span>Biggest value routes to a final destination</span>
    </header>
    <ol>
      {paths.map(path => <li key={path.id}>
        <button type="button" data-active={active === path.id} onClick={() => onPick(path)}>
          <span className="mf-path-usd">{compactUsd(path.usd)}</span>
          <span className="mf-path-hops">{path.hops} hop{path.hops === 1 ? '' : 's'} · {span(path.start, path.end)}</span>
          <span className="mf-path-route">
            {path.nodeIds.slice(1).map(address => shortAddr(address)).join(' → ')}
          </span>
        </button>
      </li>)}
    </ol>
  </section>;
}