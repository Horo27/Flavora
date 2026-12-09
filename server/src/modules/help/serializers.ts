import type { Prisma } from '../../generated/prisma/client.js';
import { publicUserSelect, toPublicUser } from '../users/serializers.js';

export const helpAnswerInclude = { user: { select: publicUserSelect } } satisfies Prisma.HelpAnswerInclude;

export const helpRequestInclude = {
  user: { select: publicUserSelect },
  // întâi sfaturile utile, apoi celelalte; în fiecare grup, de la cel mai vechi la cel mai nou
  answers: {
    where: { status: 'VISIBLE' },
    orderBy: [{ isUsefulTip: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    include: helpAnswerInclude,
  },
} satisfies Prisma.HelpRequestInclude;

type HelpAnswerRow = Prisma.HelpAnswerGetPayload<{ include: typeof helpAnswerInclude }>;
type HelpRequestRow = Prisma.HelpRequestGetPayload<{ include: typeof helpRequestInclude }>;

export function toHelpAnswer(a: HelpAnswerRow) {
  return {
    id: a.id,
    helpRequestId: a.helpRequestId,
    text: a.text,
    isUsefulTip: a.isUsefulTip,
    markedUsefulAt: a.markedUsefulAt,
    author: toPublicUser(a.user),
    createdAt: a.createdAt,
  };
}
export type HelpAnswerDto = ReturnType<typeof toHelpAnswer>;

export function toHelpRequest(r: HelpRequestRow) {
  return {
    id: r.id,
    recipeId: r.recipeId,
    description: r.description,
    photoUrl: r.photoUrl,
    /** cererea a fost creată automat dintr-un „Nu a ieșit” */
    fromFailedCook: r.cookLogId !== null,
    author: toPublicUser(r.user),
    createdAt: r.createdAt,
    answers: r.answers.map(toHelpAnswer),
  };
}
export type HelpRequestDto = ReturnType<typeof toHelpRequest>;
