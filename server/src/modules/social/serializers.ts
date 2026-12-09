import type { Prisma } from '../../generated/prisma/client.js';
import { publicUserSelect, toPublicUser } from '../users/serializers.js';

export const commentInclude = { user: { select: publicUserSelect } } satisfies Prisma.CommentInclude;

type CommentRow = Prisma.CommentGetPayload<{ include: typeof commentInclude }>;

export function toComment(c: CommentRow) {
  return {
    id: c.id,
    recipeId: c.recipeId,
    text: c.text,
    author: toPublicUser(c.user),
    createdAt: c.createdAt,
  };
}
export type CommentDto = ReturnType<typeof toComment>;
