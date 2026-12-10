import type { Notification } from '../../generated/prisma/client.js';

export function toNotification(n: Notification) {
  return { id: n.id, type: n.type, message: n.message, link: n.link, read: !!n.readAt, createdAt: n.createdAt };
}
export type NotificationDto = ReturnType<typeof toNotification>;
