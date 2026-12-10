import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getLabelBook } from '@/lib/labels';
import { labelIndex } from '@/lib/entity-labels';

// Curated labels plus this account's private labels, indexed by address.
export default function useLabelBook(enabled = true) {
  const query = useQuery({ queryKey: ['label-book'], queryFn: () => getLabelBook(), enabled, staleTime: 300000, retry: false });
  const labels = useMemo(() => labelIndex(query.data?.entities ?? [], query.data?.private ?? []), [query.data]);
  const labelFor = useCallback(address => labels.get(address) ?? null, [labels]);
  return { labels, labelFor, ...query };
}