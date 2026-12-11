import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { enrichBridgeHops } from '@/lib/bridge-enrichment';

const lookupBridges = new Set(['wormhole', 'mayan', 'relay', 'cctp']);

// Detected hops render immediately; destination details fill in as the lookups
// answer, and never block the trace.
export default function useBridgeEnrichment(hops) {
  const enrich = useServerFn(enrichBridgeHops);
  const list = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const hop of hops) {
      if (!lookupBridges.has(hop.bridgeId)) continue;
      const key = `${hop.bridgeId}:${hop.signature}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ bridge: hop.bridgeId, signature: hop.signature, direction: hop.direction });
      if (out.length >= 12) break;
    }
    return out;
  }, [hops]);
  return useQuery({
    queryKey: ['bridge-lookup', list.map(item => `${item.bridge}:${item.signature}`).join(',')],
    queryFn: () => enrich({ data: { hops: list } }),
    enabled: list.length > 0,
    staleTime: 300000,
    retry: false,
  });
}