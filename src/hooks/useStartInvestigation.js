import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { startInvestigation } from '@/lib/investigations';

export default function useStartInvestigation(userId, testTier) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: async ({ wallet, depth }) => {
    const investigation = await startInvestigation({ data: { wallet, depth, testTier } });
    if (!investigation) throw new Error('An active pass for this trace depth is required.');
    return investigation;
  }, onSuccess: investigation => {
    void queryClient.invalidateQueries({ queryKey: ['investigation-history', userId] });
    return navigate({ to: '/trace/$investigationId', params: { investigationId: investigation.id }, search: { start: true } });
  } });
}