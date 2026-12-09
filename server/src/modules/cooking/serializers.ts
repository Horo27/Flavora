import type { Prisma } from '../../generated/prisma/client.js';
import { publicUserSelect, toPublicUser } from '../users/serializers.js';

export const cookLogInclude = { user: { select: publicUserSelect } } satisfies Prisma.CookLogInclude;

type CookLogRow = Prisma.CookLogGetPayload<{ include: typeof cookLogInclude }>;

export function toCookLog(l: CookLogRow) {
  return {
    id: l.id,
    recipeId: l.recipeId,
    outcome: l.outcome,
    note: l.note,
    photoUrl: l.photoUrl,
    author: toPublicUser(l.user),
    createdAt: l.createdAt,
  };
}
export type CookLogDto = ReturnType<typeof toCookLog>;
