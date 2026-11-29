import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { caseShareId, shareId } from '@/lib/share-schema';
import { validWallet } from '@/lib/trace-model';
import { wallet as caseWallet } from '@/components/report/data';
import { readWalletBalances } from '@/lib/wallet-balances.server';

export const getWalletBalances = createServerFn().middleware([requireUser])
  .validator(z.string().max(44).refine(validWallet))
  .handler(({ data }) => readWalletBalances(data));

export const getPublicReportBalances = createServerFn()
  .validator(shareId)
  .handler(async ({ data, context }) => {
    if (caseShareId.test(data)) return readWalletBalances(caseWallet);
    const { items } = await context.getBase44().asServiceRole.entities.SharedReport.filter({ share_id: data }, { limit: 1 });
    const wallet = items[0]?.payload?.wallet;
    if (!validWallet(wallet)) throw new Error('Shared report not found.');
    return readWalletBalances(wallet);
  });