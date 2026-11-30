import { createServerFn } from '@tanstack/react-start';
import { setResponseStatus } from '@tanstack/react-start/server';
import { requireUser } from '@/lib/auth-middleware';
import { canUseSoltraceStaffTools } from '@/lib/soltrace-owner';

export const loadShowcaseDraft = createServerFn({ method: 'GET' }).middleware([requireUser]).handler(({ context }) => {
  if (!canUseSoltraceStaffTools(context.user)) {
    setResponseStatus(404);
    throw new Error('Not found');
  }
  return 'Follow the funds in SolTrace Case File 001. Explore the interactive Solana transfer map, follow a route, and open the evidence behind it. No sign-in required.\n\nhttps://sol-trace.app/#case-file';
});