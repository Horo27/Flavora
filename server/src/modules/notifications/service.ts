/**
 * Notificările (U15). Deocamdată doar se scriu (deciziile de moderare, M2); interfața, citirea și
 * celelalte tipuri vin în Sprintul 5. Se apelează în aceeași tranzacție cu acțiunea.
 */
import type { NotificationType } from '../../generated/prisma/enums.js';
import type { Tx } from '../gamification/service.js';

export type NotificationInput = { userId: string; type: NotificationType; message: string; link?: string | null };

export async function notify(tx: Tx, notifications: NotificationInput[]) {
  if (!notifications.length) return;
  // un cont șters nu mai primește nimic (ex. autorul unei rețete păstrate după ștergerea contului)
  const ids = [...new Set(notifications.map((n) => n.userId))];
  const active = new Set((await tx.user.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true } })).map((u) => u.id));
  const data = notifications.filter((n) => active.has(n.userId));
  if (!data.length) return;
  await tx.notification.createMany({
    data: data.map((n) => ({ userId: n.userId, type: n.type, message: n.message, link: n.link ?? null })),
  });
}
