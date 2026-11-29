import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { popularSharedReports } from '@/lib/share-server';

export default function PopularShares() {
  const { data, isPending, isError } = useQuery({ queryKey: ['popular-shared-reports'], queryFn: () => popularSharedReports(), staleTime: 30_000 });
  return <details className="rounded-md border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Most shared investigations</summary>
    {isPending ? <p role="status">Loading rankings…</p> : isError ? <p>Rankings unavailable.</p> : !data?.length ? <p>No share actions recorded yet.</p> :
      <ol className="mt-2 list-decimal space-y-2 pl-5">{data.map(({ id, label, count }) => <li key={id}>
        {id === 'case-001' ? <Link className="underline" to="/">{label}</Link> : <Link className="underline" to="/shared/$shareId" params={{ shareId: id }}>{label}</Link>} <span className="text-muted-foreground">· {count} {count === 1 ? 'share' : 'shares'}</span>
      </li>)}</ol>}
  </details>;
}