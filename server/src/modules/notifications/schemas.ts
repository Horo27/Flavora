import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

export const NotificationsQuery = PaginationQuery.extend({
  /** ?unread=true: doar necititele */
  unread: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

/** Fără `ids`: toate notificările devin citite. */
export const MarkReadBody = z.object({
  ids: z.array(z.uuid({ error: 'Id de notificare invalid' })).min(1).max(100).optional(),
});
