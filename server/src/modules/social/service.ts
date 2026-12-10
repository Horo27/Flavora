/**
 * Aprecieri și comentarii pe rețete (U6). Aprecierea aduce autorului +1, cu reguli anti-abuz
 * (docs/gamification.md); comentariile nu dau puncte: punctele răsplătesc gătitul, nu popularitatea.
 */
import { last24Hours } from '../../lib/dates.js';
import { forbidden, notFound } from '../../lib/errors.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import type { AuthUser } from '../../middleware/auth.js';
import { LIMITS, POINTS } from '../gamification/rules.js';
import { award, likeSourceId, lockUsers, revokeBySource, type Tx } from '../gamification/service.js';
import { commentMessage, links } from '../notifications/messages.js';
import { notify } from '../notifications/service.js';
import { assertCanAct, assertCanView } from '../recipes/service.js';
import type { z } from 'zod';
import type { CommentBody, CommentsQuery } from './schemas.js';
import { commentInclude, toComment, type CommentDto } from './serializers.js';

export type LikeResult = { liked: boolean; likesCount: number };

const recipeAccess = { select: { authorId: true, status: true, visibility: true } } as const;

async function likesCount(tx: Tx, recipeId: string) {
  return (await tx.recipe.findUniqueOrThrow({ where: { id: recipeId }, select: { likesCount: true } })).likesCount;
}

/** Idempotent: a doua apreciere a aceleiași rețete nu schimbă nimic. */
export async function likeRecipe(recipeId: string, userId: string): Promise<LikeResult> {
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, ...recipeAccess });
  assertCanAct(recipe, userId);

  return prisma.$transaction(async (tx) => {
    // Autorul, înainte de orice scriere: aprecierile simultane pe rețetele lui trec pe rând de limita zilnică.
    await lockUsers(tx, recipe.authorId);
    const { count } = await tx.like.createMany({ data: [{ userId, recipeId }], skipDuplicates: true });
    if (count) {
      await tx.recipe.update({ where: { id: recipeId }, data: { likesCount: { increment: 1 } } });
      await rewardLike(tx, recipe.authorId, userId, recipeId);
    }
    return { liked: true, likesCount: await likesCount(tx, recipeId) };
  });
}

/**
 * +1 pentru autor, o singură dată pe pereche (utilizator, rețetă): dacă există deja o tranzacție
 * pentru aceeași sursă, chiar retrasă, nu se mai dă nimic, altfel apreciere–retragere–apreciere
 * ar aduna puncte. Fără puncte pentru propria rețetă și peste plafonul zilnic al autorului.
 */
async function rewardLike(tx: Tx, authorId: string, userId: string, recipeId: string) {
  if (authorId === userId) return;
  const sourceId = likeSourceId(userId, recipeId);
  if (await tx.pointTransaction.count({ where: { sourceType: 'Like', sourceId } })) return;

  const today = await tx.pointTransaction.aggregate({
    where: { userId: authorId, reason: 'LIKE_RECEIVED', revokedAt: null, createdAt: { gte: last24Hours() } },
    _sum: { amount: true },
  });
  if ((today._sum.amount ?? 0) + POINTS.likeReceived > LIMITS.likePointsPerDay) return;

  await award(tx, {
    userId: authorId,
    amount: POINTS.likeReceived,
    reason: 'LIKE_RECEIVED',
    sourceType: 'Like',
    sourceId,
    grantedById: userId,
  });
}

/** Idempotent. Punctul autorului pentru această apreciere se retrage. */
export async function unlikeRecipe(recipeId: string, userId: string): Promise<LikeResult> {
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, ...recipeAccess });
  assertCanAct(recipe, userId);

  return prisma.$transaction(async (tx) => {
    // Aceeași ordine ca la apreciere (întâi autorul, apoi rețeta), ca două cereri opuse să nu se blocheze reciproc.
    await lockUsers(tx, recipe.authorId);
    const { count } = await tx.like.deleteMany({ where: { userId, recipeId } });
    if (count) {
      await tx.recipe.updateMany({ where: { id: recipeId, likesCount: { gt: 0 } }, data: { likesCount: { decrement: 1 } } });
      await revokeBySource(tx, 'Like', likeSourceId(userId, recipeId));
    }
    return { liked: false, likesCount: await likesCount(tx, recipeId) };
  });
}

/** Comentariile vizibile ale unei rețete, cele mai noi primele. */
export async function listComments(
  recipeId: string,
  viewer: AuthUser | undefined,
  query: z.infer<typeof CommentsQuery>,
): Promise<Paginated<CommentDto>> {
  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    select: { authorId: true, status: true, visibility: true, shareToken: true },
  });
  assertCanView(recipe, viewer, query.share);

  const where = { recipeId, status: 'VISIBLE' } as const;
  const [total, rows] = await Promise.all([
    prisma.comment.count({ where }),
    prisma.comment.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: commentInclude,
    }),
  ]);
  return { items: rows.map(toComment), page: query.page, pageSize: query.pageSize, total };
}

/** Autorul rețetei primește o notificare (U15), dacă nu își comentează propria rețetă. */
export async function createComment(recipeId: string, userId: string, input: z.infer<typeof CommentBody>): Promise<CommentDto> {
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, select: { ...recipeAccess.select, title: true } });
  assertCanAct(recipe, userId);
  return prisma.$transaction(async (tx) => {
    const comment = await tx.comment.create({ data: { recipeId, userId, text: input.text }, include: commentInclude });
    await notify(
      tx,
      [{ userId: recipe.authorId, type: 'COMMENT', message: commentMessage(comment.user.displayName, recipe.title, input.text), link: links.comments(recipeId) }],
      userId,
    );
    return toComment(comment);
  });
}

/** Doar autorul comentariului; moderatorii folosesc coada de moderare. Ștergerea e logică. */
export async function deleteComment(id: string, user: AuthUser) {
  const comment = await prisma.comment.findUnique({ where: { id }, select: { userId: true, status: true } });
  if (!comment || comment.status === 'DELETED') throw notFound('Comentariul nu există');
  if (comment.userId !== user.id) throw forbidden('Doar autorul poate șterge comentariul');
  await prisma.comment.update({ where: { id }, data: { status: 'DELETED' } });
}
