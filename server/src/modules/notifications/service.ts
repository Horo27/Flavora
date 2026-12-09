/**
 * Notificările (U15). Deocamdată doar se scriu (deciziile de moderare, M2); interfața, citirea și
 * celelalte tipuri vin în Sprintul 5. Se apelează în aceeași tranzacție cu acțiunea.
 */
import type { NotificationType } from '../../generated/prisma/enums.js';
import type { Tx } from '../gamification/service.js';

export type NotificationInput = { userId: string; type: NotificationType; message: string; link?: string | null };

export async function notify(tx: Tx, notifications: NotificationInput[]) {
  if (!notifications.length) return;
  await tx.notification.createMany({
    data: notifications.map((n) => ({ userId: n.userId, type: n.type, message: n.message, link: n.link ?? null })),
  });
}
