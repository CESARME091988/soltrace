import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getPublicReportBalances, getWalletBalances } from '@/lib/wallet-balances';

export function useWalletBalances({ wallet, shareId, enabled = true }) {
  const getPrivate = useServerFn(getWalletBalances);
  const getPublic = useServerFn(getPublicReportBalances);
  return useQuery({
    queryKey: ['wallet-balances', shareId ? 'public' : 'private', shareId ?? wallet],
    queryFn: () => shareId ? getPublic({ data: shareId }) : getPrivate({ data: wallet }),
    enabled: enabled && Boolean(shareId ?? wallet),
    staleTime: 60_000,
    retry: false,
  });
}