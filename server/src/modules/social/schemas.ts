import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

export const COMMENT_MAX = 1000;

export const CommentBody = z.object({
  text: z
    .string({ error: 'Scrie un comentariu' })
    .trim()
    .min(1, 'Scrie un comentariu')
    .max(COMMENT_MAX, `Comentariul poate avea cel mult ${COMMENT_MAX} de caractere`),
});

export const CommentsQuery = PaginationQuery.extend({ share: z.string().optional() });
