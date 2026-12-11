import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { getInvestigationList } from '@/lib/investigations';
import { short, traceDepthLabel, utc } from '@/lib/trace-model';

export default function RecentInvestigations({ userId }) {
  const { data, isPending } = useQuery({
    queryKey: ['launcher-recent', userId],
    queryFn: () => getInvestigationList({ data: {} }),
    enabled: !!userId,
  });
  const items = (data?.items ?? []).filter(item => item.tier !== 'free').slice(0, 3);
  if (isPending || !items.length) return null;
  return <section className="st-section" aria-labelledby="launcher-recent-title">
    <div className="st-section-head">
      <h2 id="launcher-recent-title">Recent investigations</h2>
      <Link to="/investigations">All investigations</Link>
    </div>
    <div className="st-recent">
      {items.map(item => <Link key={item.id} to="/trace/$investigationId" params={{ investigationId: item.id }} className="st-recent-item">
        <span className="st-recent-wallet">{item.name || short(item.wallet)}</span>
        <span className="st-recent-meta">
          <span>{traceDepthLabel(item.depth)}</span>
          {item.name && <span className="font-mono">{short(item.wallet)}</span>}
          <span>Started {utc(Date.parse(item.created_date) / 1000)}</span>
        </span>
        <span className="st-recent-open">Open</span>
      </Link>)}
    </div>
  </section>;
}