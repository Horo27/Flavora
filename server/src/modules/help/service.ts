/**
 * Cereri de ajutor pe rețete (U10) și „sfat util” marcat de autorul rețetei (U11).
 * Cererile apar și automat, dintr-un „Nu a ieșit” (vezi cooking/service.ts).
 */
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { startOfMonth } from '../../lib/dates.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { storage } from '../../lib/storage/index.js';
import type { AuthUser } from '../../middleware/auth.js';
import { LIMITS, POINTS } from '../gamification/rules.js';
import { award, lockUsers } from '../gamification/service.js';
import { assertCanAct, assertCanView } from '../recipes/service.js';
import type { z } from 'zod';
import type { HelpAnswerBody, HelpListQuery, HelpRequestBody } from './schemas.js';
import { helpAnswerInclude, helpRequestInclude, toHelpAnswer, toHelpRequest, type HelpAnswerDto, type HelpRequestDto } from './serializers.js';

const recipeAccess = { select: { authorId: true, status: true, visibility: true } } as const;

/** Cerere făcută direct din tabul Ajutor, fără un „Am gătit-o” eșuat. */
export async function createHelpRequest(
  recipeId: string,
  userId: string,
  input: z.infer<typeof HelpRequestBody>,
  file?: { buffer: Buffer; mimetype: string },
): Promise<HelpRequestDto> {
  assertCanAct(await prisma.recipe.findUnique({ where: { id: recipeId }, ...recipeAccess }), userId);

  const stored = file ? await storage.save(file, 'help') : null;
  try {
    const request = await prisma.helpRequest.create({
      data: { recipeId, userId, description: input.description, photoUrl: stored?.url ?? null, photoStorageId: stored?.storageId ?? null },
      include: helpRequestInclude,
    });
    return toHelpRequest(request);
  } catch (err) {
    if (stored) await storage.remove(stored.storageId).catch((e) => console.warn('Nu am putut șterge fișierul', stored.storageId, e));
    throw err;
  }
}

/** Cererile vizibile ale unei rețete, cele mai noi primele, cu răspunsurile lor. */
export async function listHelpRequests(
  recipeId: string,
  viewer: AuthUser | undefined,
  query: z.infer<typeof HelpListQuery>,
): Promise<Paginated<HelpRequestDto>> {
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, select: { authorId: true, status: true, visibility: true, shareToken: true } });
  assertCanView(recipe, viewer, query.share);

  const where = { recipeId, status: 'VISIBLE' } as const;
  const [total, rows] = await Promise.all([
    prisma.helpRequest.count({ where }),
    prisma.helpRequest.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: helpRequestInclude,
    }),
  ]);
  return { items: rows.map(toHelpRequest), page: query.page, pageSize: query.pageSize, total };
}

export async function answerHelpRequest(helpRequestId: string, userId: string, input: z.infer<typeof HelpAnswerBody>): Promise<HelpAnswerDto> {
  const request = await prisma.helpRequest.findUnique({ where: { id: helpRequestId }, select: { status: true, recipe: recipeAccess } });
  if (!request || request.status !== 'VISIBLE') throw notFound('Cererea de ajutor nu există');
  assertCanAct(request.recipe, userId);

  const answer = await prisma.helpAnswer.create({ data: { helpRequestId, userId, text: input.text }, include: helpAnswerInclude });
  return toHelpAnswer(answer);
}

export type MarkUsefulResult = {
  answer: HelpAnswerDto;
  pointsAwarded: number;
  /** sfatul a fost marcat și fixat, dar perechea autor → utilizator a atins limita lunară de puncte */
  limitReached: boolean;
  /** răspunsul era deja marcat: nu s-a schimbat nimic */
  alreadyMarked: boolean;
};

/**
 * Autorul rețetei marchează un răspuns ca „sfat util”: sfatul se fixează pe rețetă, iar cel care
 * l-a dat primește puncte, cel mult LIMITS.usefulTipsSamePairPerMonth ori pe lună calendaristică
 * (ora României) de la același autor. Marcarea e definitivă.
 */
export async function markUseful(answerId: string, userId: string): Promise<MarkUsefulResult> {
  const answer = await prisma.helpAnswer.findUnique({
    where: { id: answerId },
    include: { ...helpAnswerInclude, helpRequest: { select: { status: true, recipe: { select: { authorId: true, status: true } } } } },
  });
  if (!answer || answer.status !== 'VISIBLE' || answer.helpRequest.status !== 'VISIBLE' || answer.helpRequest.recipe.status === 'DELETED') {
    throw notFound('Răspunsul nu există');
  }
  if (answer.helpRequest.recipe.authorId !== userId) throw forbidden('Doar autorul rețetei poate marca un sfat util');
  if (answer.userId === userId) throw badRequest('Nu îți poți marca propriul răspuns ca sfat util');

  const unchanged = { answer: toHelpAnswer(answer), pointsAwarded: 0, limitReached: false, alreadyMarked: true };
  if (answer.isUsefulTip) return unchanged;

  return prisma.$transaction(async (tx) => {
    // Blocăm întâi utilizatorul care primește punctele: două marcări simultane nu pot trece amândouă de limită.
    await lockUsers(tx, answer.userId);
    const { count } = await tx.helpAnswer.updateMany({
      where: { id: answerId, isUsefulTip: false },
      data: { isUsefulTip: true, markedUsefulAt: new Date() },
    });
    const marked = toHelpAnswer(await tx.helpAnswer.findUniqueOrThrow({ where: { id: answerId }, include: helpAnswerInclude }));
    if (!count) return { ...unchanged, answer: marked }; // marcat între timp de o altă cerere

    const givenThisMonth = await tx.pointTransaction.count({
      where: { userId: answer.userId, grantedById: userId, reason: 'USEFUL_TIP', revokedAt: null, createdAt: { gte: startOfMonth() } },
    });
    if (givenThisMonth >= LIMITS.usefulTipsSamePairPerMonth) {
      return { answer: marked, pointsAwarded: 0, limitReached: true, alreadyMarked: false };
    }

    await award(tx, {
      userId: answer.userId,
      amount: POINTS.usefulTip,
      reason: 'USEFUL_TIP',
      sourceType: 'HelpAnswer',
      sourceId: answerId,
      grantedById: userId,
    });
    return { answer: marked, pointsAwarded: POINTS.usefulTip, limitReached: false, alreadyMarked: false };
  });
}
