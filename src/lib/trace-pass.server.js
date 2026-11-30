import { canUseSoltraceStaffTools } from '@/lib/soltrace-owner';
import { FREE_INVESTIGATION_UNTIL } from '@/lib/investigation-access';

export function activeTracePass(context, testTier) {
  if (!context.user?.id) return null;
  if (testTier && canUseSoltraceStaffTools(context.user)) return { tier: testTier, ownerTest: true };
  return { tier: 'full', until: FREE_INVESTIGATION_UNTIL };
}