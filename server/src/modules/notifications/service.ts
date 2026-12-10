/**
 * Notificările (U15). Se scriu cu notify(), în aceeași tranzacție cu acțiunea care le declanșează
 * (textele sunt în messages.ts și, pentru deciziile de moderare, în moderation/messages.ts), și se
 * citesc din clopoțelul din bara de sus și din pagina /notificari.
 */
import type { NotificationType } from '../../generated/prisma/enums.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import type { Tx } from '../gamification/service.js';
import type { z } from 'zod';
import type { MarkReadBody, NotificationsQuery } from './schemas.js';
import { toNotification, type NotificationDto } from './serializers.js';

export type NotificationInput = { userId: string; type: NotificationType; message: string; link?: string | null };

/**
 * Scrie notificările. Sare peste conturile șterse (ex. autorul unei rețete păstrate după ștergerea
 * contului). Nimeni nu primește notificări pentru propriile acțiuni: apelantul exclude cine a acționat
 * când e și destinatar (ex. propriul comentariu), iar `actorId` face asta automat.
 */
export async function notify(tx: Tx, notifications: NotificationInput[], actorId?: string) {
  const wanted = actorId ? notifications.filter((n) => n.userId !== actorId) : notifications;
  if (!wanted.length) return;
  const ids = [...new Set(wanted.map((n) => n.userId))];
  const active = new Set((await tx.user.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true } })).map((u) => u.id));
  const data = wanted.filter((n) => active.has(n.userId));
  if (!data.length) return;
  await tx.notification.createMany({
    data: data.map((n) => ({ userId: n.userId, type: n.type, message: n.message, link: n.link ?? null })),
  });
}

export const unreadCount = (userId: string) => prisma.notification.count({ where: { userId, readAt: null } });

/** Notificările utilizatorului, cele mai noi primele, plus câte sunt necitite (pentru clopoțel). */
export async function listNotifications(
  userId: string,
  query: z.infer<typeof NotificationsQuery>,
): Promise<Paginated<NotificationDto> & { unreadCount: number }> {
  const where = { userId, ...(query.unread && { readAt: null }) };
  const [total, rows, unread] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    unreadCount(userId),
  ]);
  return { items: rows.map(toNotification), page: query.page, pageSize: query.pageSize, total, unreadCount: unread };
}

/**
 * Marchează ca citite notificările date (doar ale utilizatorului; id-urile altora sunt ignorate)
 * sau, fără `ids`, pe toate. Idempotent: o notificare deja citită își păstrează data citirii.
 */
export async function markRead(userId: string, input: z.infer<typeof MarkReadBody>): Promise<{ unreadCount: number }> {
  await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(input.ids && { id: { in: input.ids } }) },
    data: { readAt: new Date() },
  });
  return { unreadCount: await unreadCount(userId) };
}
