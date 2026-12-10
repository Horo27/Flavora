import { z } from 'zod';

export const FeedQuery = z.object({
  /** din `nextCursor` al paginii anterioare */
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});
