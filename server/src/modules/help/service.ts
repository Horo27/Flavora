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
import { award, lockUsers, type Tx } from '../gamification/service.js';
import { helpAnswerMessage, helpRequestMessage, links, usefulTipMessage } from '../notifications/messages.js';
import { notify } from '../notifications/service.js';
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
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, select: { ...recipeAccess.select, title: true } });
  assertCanAct(recipe, userId);

  const stored = file ? await storage.save(file, 'help') : null;
  try {
    return await prisma.$transaction(async (tx) => {
      const request = await tx.helpRequest.create({
        data: { recipeId, userId, description: input.description, photoUrl: stored?.url ?? null, photoStorageId: stored?.storageId ?? null },
        include: helpRequestInclude,
      });
      await notifyHelpRequest(tx, { id: request.id, recipeId, description: input.description }, recipe, userId);
      return toHelpRequest(request);
    });
  } catch (err) {
    if (stored) await storage.remove(stored.storageId).catch((e) => console.warn('Nu am putut șterge fișierul', stored.storageId, e));
    throw err;
  }
}

/**
 * Autorul rețetei află de o cerere nouă (U15), din tabul Ajutor sau dintr-un „Nu a ieșit”
 * (cooking/service.ts). Nu și când cere ajutor la propria rețetă.
 */
export async function notifyHelpRequest(
  tx: Tx,
  request: { id: string; recipeId: string; description: string },
  recipe: { authorId: string; title: string },
  userId: string,
) {
  const { displayName } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true } });
  await notify(
    tx,
    [
      {
        userId: recipe.authorId,
        type: 'HELP_REQUEST',
        message: helpRequestMessage(displayName, recipe.title, request.description),
        link: links.helpRequest(request.recipeId, request.id),
      },
    ],
    userId,
  );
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
  const request = await prisma.helpRequest.findUnique({
    where: { id: helpRequestId },
    select: { status: true, userId: true, recipeId: true, recipe: { select: { ...recipeAccess.select, title: true } } },
  });
  if (!request || request.status !== 'VISIBLE') throw notFound('Cererea de ajutor nu există');
  assertCanAct(request.recipe, userId);

  return prisma.$transaction(async (tx) => {
    const answer = await tx.helpAnswer.create({ data: { helpRequestId, userId, text: input.text }, include: helpAnswerInclude });
    // Cel care a cerut ajutorul află de răspuns (U15), dacă nu și-a răspuns singur.
    await notify(
      tx,
      [
        {
          userId: request.userId,
          type: 'HELP_ANSWER',
          message: helpAnswerMessage(answer.user.displayName, request.recipe.title, input.text),
          link: links.helpRequest(request.recipeId, helpRequestId),
        },
      ],
      userId,
    );
    return toHelpAnswer(answer);
  });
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
    include: {
      ...helpAnswerInclude,
      helpRequest: {
        select: { status: true, recipe: { select: { id: true, authorId: true, status: true, title: true, author: { select: { displayName: true } } } } },
      },
    },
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
    const limitReached = givenThisMonth >= LIMITS.usefulTipsSamePairPerMonth;
    if (!limitReached) {
      await award(tx, {
        userId: answer.userId,
        amount: POINTS.usefulTip,
        reason: 'USEFUL_TIP',
        sourceType: 'HelpAnswer',
        sourceId: answerId,
        grantedById: userId,
      });
    }
    const pointsAwarded = limitReached ? 0 : POINTS.usefulTip;

    // Cel care a dat sfatul află că a fost fixat (U15), cu punctele, dacă le-a primit.
    const { recipe } = answer.helpRequest;
    await notify(tx, [
      {
        userId: answer.userId,
        type: 'USEFUL_TIP',
        message: usefulTipMessage(recipe.author.displayName, recipe.title, pointsAwarded),
        link: links.helpRequest(recipe.id, answer.helpRequestId),
      },
    ]);
    return { answer: marked, pointsAwarded, limitReached, alreadyMarked: false };
  });
}
