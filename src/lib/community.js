import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';

const threadId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const linkPattern = /(?:\b[a-z][a-z\d+.-]*:\/\/|\b(?:mailto|tel|sms):\S|\bwww\.|(?<![\p{L}\p{N}_])(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:[\p{L}]{2,63}|xn--[a-z\d-]+)(?![\p{L}\p{N}_-])|\b(?:\d{1,3}\.){3}\d{1,3}(?=[:/]))/iu;

function containsLink(body) {
  return linkPattern.test(body.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[。｡]/g, '.'));
}

export const listCommunityMessages = createServerFn({ method: 'GET' })
  .validator(z.object({ threadId: threadId.optional(), cursor: z.string().max(2000).optional() }))
  .handler(async ({ context, data }) => {
    const messages = context.getBase44().asServiceRole.entities.CommunityMessage;
    if (data.threadId && !(await messages.count({ id: data.threadId, thread_id: '' }))) {
      return { items: [], threadMissing: true };
    }
    const page = await messages.filter({ thread_id: data.threadId ?? '' }, {
      sort: '-created_date', limit: 20, cursor: data.cursor,
    });
    return {
      items: page.items.map(({ id, kind, body, staff, created_date }) => ({ id, kind, body, staff, created_date })),
      cursor: page.has_more ? page.next_cursor : undefined,
    };
  });

export const postCommunityMessage = createServerFn({ method: 'POST' })
  .validator(z.object({
    kind: z.enum(['question', 'feedback', 'announcement']),
    body: z.string().trim().min(1).max(1200),
    threadId: threadId.optional(),
  }))
  .handler(async ({ context, data }) => {
    if (containsLink(data.body)) return { error: 'Links aren’t allowed in community posts or replies.' };
    const client = context.getBase44();
    const messages = client.asServiceRole.entities.CommunityMessage;
    const user = getRequest().headers.has('authorization') ? await client.auth.me().catch(error => {
      if (error.status === 401 || error.status === 403) return null;
      throw error;
    }) : null;
    const staff = user?.role === 'admin';
    if (data.kind === 'announcement' && !staff) return { error: 'Only SolTrace admins can post announcements.' };
    const parent = data.threadId ?? '';
    const recent = { created_date: { $gte: new Date(Date.now() - 60_000).toISOString() } };
    const [parentExists, volume, duplicate] = await Promise.all([
      parent ? messages.count({ id: parent, thread_id: '' }) : true,
      staff ? 0 : messages.count(recent),
      messages.count({ ...recent, thread_id: parent, body: data.body }),
    ]);
    if (!parentExists) return { error: 'This conversation is no longer available.' };
    if (duplicate) return { error: 'This message was just posted.' };
    if (volume >= 15) return { error: 'The community is busy. Try again in a minute.' };
    await messages.create({ thread_id: parent, kind: parent ? 'reply' : data.kind, body: data.body, staff });
    return { ok: true };
  });