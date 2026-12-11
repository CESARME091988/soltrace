import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { startInvestigation } from '@/lib/investigations';
import { base44 } from '@/api/base44Client';

export default function useStartInvestigation(userId, testTier) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: async ({ wallet, depth, budget, notify, name, from, to, startBefore }) => {
    const request = startInvestigation({ data: { wallet, depth, budget, notify, name, from, to, startBefore, testTier } });
    base44.analytics.track({ eventName: 'trace_run_started' });
    const investigation = await request;
    if (!investigation) throw new Error('Could not start an investigation at this depth.');
    return investigation;
  }, onSuccess: investigation => {
    void queryClient.invalidateQueries({ queryKey: ['investigation-history', userId] });
    return navigate({ to: '/trace/$investigationId', params: { investigationId: investigation.id }, search: { start: true } });
  } });
}