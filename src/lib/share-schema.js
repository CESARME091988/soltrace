import { z } from 'zod';
import { validWallet } from '@/lib/trace-model';

const wallet = z.string().max(44).refine(validWallet);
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
    edges: z.array(z.object({ source: wallet, target: wallet, label: z.string().max(120) })).max(4200),
  }).nullable(),
});
export async function reportKey(report) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(report)));
  return Array.from(new Uint8Array(hash).slice(0, 16), n => n.toString(16).padStart(2, '0')).join('');
}