import { z } from 'zod';
import { validWallet } from '@/lib/trace-model';

const wallet = z.string().max(44).refine(validWallet);
const tokenKey = z.string().max(64);
const units = z.string().max(40);
const decimals = z.number().int().min(0).max(18);
// The case-file snapshot carried with a share: the transfers, the token totals
// and the poisoning check, so the public page can show the same sections as the
// live trace without an account.
const snapshot = z.object({
  takenAt: z.number().min(0),
  analyzed: z.number().int().min(0),
  transfers: z.array(z.object({ t: z.number(), from: wallet, to: wallet, token: tokenKey, units, decimals, sig: z.string().max(90) })).max(600),
  tokens: z.array(z.object({ token: tokenKey, inUnits: units, inDecimals: decimals, outUnits: units, outDecimals: decimals })).max(40),
  poison: z.object({
    addresses: z.number().int().min(0),
    dust: z.number().int().min(0),
    attempts: z.array(z.object({ lookalike: wallet, real: wallet, count: z.number().int().min(1), time: z.number().min(0) })).max(40),
    sigs: z.array(z.string().max(90)).max(400),
  }),
});
export const caseShareId = /^case-001(?:-node-(?:[0-9]|1[01]))?$/;
export const traceShareId = /^[a-f0-9]{32}$/;
export const shareId = z.string().max(32).refine(id => caseShareId.test(id) || traceShareId.test(id));
export const sharePlatform = z.enum(['x', 'youtube', 'facebook', 'instagram', 'link', 'thread', 'png']);
export const sharePayload = z.object({
  title: z.enum(['Solana wallet trace', 'Solana node detail']),
  wallet,
  members: z.array(wallet).max(150),
  summary: z.string().max(280),
  facts: z.array(z.string().max(220)).max(12),
  steps: z.array(z.string().max(450)).max(100),
  narrative: z.array(z.string().max(450)).max(100),
  graph: z.object({
    nodes: z.array(z.object({ id: wallet, label: z.string().max(120), x: z.number().min(-100000).max(100000), y: z.number().min(-100000).max(100000), members: z.array(wallet).max(150) })).max(65),
    edges: z.array(z.object({
      source: wallet, target: wallet, label: z.string().max(120),
      amount: z.string().max(60).optional(), count: z.number().int().min(1).max(100000).optional(), time: z.number().min(0).optional(),
    })).max(4200),
  }).nullable(),
  snapshot: snapshot.optional(),
});
export async function reportKey(report) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(report)));
  return Array.from(new Uint8Array(hash).slice(0, 16), n => n.toString(16).padStart(2, '0')).join('');
}