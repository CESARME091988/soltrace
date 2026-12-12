import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { crossChain } from '@/lib/cross-chain-config';
import { resolveExits } from '@/lib/cross-chain-exits.server';
import { buildWallet, invalidateWalletCache } from '@/lib/cross-chain-wallet.server';

// Only public transaction hashes, addresses and amounts cross this boundary:
// never notes, labels, pins or case data.
const OrderInput = z.object({
  receiver: z.string().max(42).optional(),
  chainName: z.string().max(40).optional(),
  takeAmount: z.string().max(40).optional(),
  takeMeta: z.object({ symbol: z.string().max(24).optional(), decimals: z.number().int().min(0).max(36).optional() }).optional(),
}).optional();

const ExitInput = z.object({
  key: z.string().max(140),
  bridge: z.enum(['debridge', 'wormhole', 'mayan', 'relay', 'cctp']),
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/),
  time: z.number().int().nonnegative(),
  sentUnits: z.string().regex(/^\d{1,40}$/),
  sentDecimals: z.number().int().min(0).max(18),
  sentToken: z.string().max(64),
  destChain: z.string().max(60).optional(),
  destAddress: z.string().max(120).optional(),
  hint: z.string().max(42).optional(),
  hintChain: z.string().max(40).optional(),
  apiSent: z.string().max(40).optional(),
  apiReceived: z.string().max(40).optional(),
  apiReceivedToken: z.string().max(24).optional(),
  order: OrderInput,
});

const AddressInput = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
const ChainInput = z.union([z.literal(1), z.literal(8453), z.literal(42161)]);

// The drawer can carry the exit it was opened from, so the wallet reconciles
// against that bridge payout instead of showing an empty inflow row.
const WalletExitInput = z.object({
  key: z.string().max(140),
  time: z.number().int().nonnegative(),
  sentUnits: z.string().max(40).optional(),
  sentDecimals: z.number().int().min(0).max(18).optional(),
  sentToken: z.string().max(64).optional(),
  apiSent: z.string().max(40).optional(),
  apiReceived: z.string().max(40).optional(),
  apiReceivedToken: z.string().max(24).optional(),
});

export const resolveCrossChainExits = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({
    exits: z.array(ExitInput).max(12),
    reference: z.array(z.string().max(80)).max(20).optional(),
    depth: z.number().int().min(1).max(2).optional(),
  }))
  .handler(async ({ context, data }) => {
    if (!crossChain.enabled) return { exits: {}, wallets: {} };
    if (data.depth && data.depth > crossChain.maxDepth) return { exits: {}, wallets: {}, capped: true };
    return resolveExits(context, data.exits, { reference: data.reference ?? [] });
  });

export const readCrossChainWallet = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({
    chainId: ChainInput,
    address: AddressInput,
    firstInflow: z.number().int().nonnegative().optional(),
    depth: z.number().int().min(1).max(2).optional(),
    refresh: z.boolean().optional(),
    reference: z.array(z.string().max(80)).max(20).optional(),
    exits: z.array(WalletExitInput).max(12).optional(),
    from: AddressInput.optional(),
  }))
  .handler(async ({ context, data }) => {
    if (!crossChain.enabled) return null;
    if (data.depth && data.depth > crossChain.maxDepth) return null;
    if (data.refresh) await invalidateWalletCache(context, data.chainId, data.address);
    return buildWallet(context, {
      chainId: data.chainId,
      address: data.address,
      firstInflow: data.firstInflow ?? 0,
      reference: data.reference ?? [],
      exits: data.exits ?? [],
      from: data.from ?? '',
    });
  });