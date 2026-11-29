import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { activeTracePass } from '@/lib/trace-pass.server';
import { readCircleMovements } from '@/lib/trace-cctp.server';

export const lookupCircleTransfer = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/) }))
  .handler(async ({ context, data }) => {
    if ((await activeTracePass(context))?.tier !== 'full') return { error: 'An active Full Investigation pass is required.' };
    return readCircleMovements(data.signature);
  });