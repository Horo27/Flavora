/**
 * „Am gătit-o” (U9): jurnalul de gătit, cu poză și notă. Un succes aduce puncte și insigne
 * (regulile sunt în gamification/rules.ts și docs/gamification.md); un eșec deschide automat
 * o cerere de ajutor pe rețetă (U10).
 */
import { last24Hours } from '../../lib/dates.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { storage } from '../../lib/storage/index.js';
import type { AuthUser } from '../../middleware/auth.js';
import type { Difficulty, Rank } from '../../generated/prisma/enums.js';
import { LIMITS, POINTS, RANKS } from '../gamification/rules.js';
import { award, checkTechniqueBadges, lockUsers, revokeBySource, type Tx } from '../gamification/service.js';
import { notifyHelpRequest } from '../help/service.js';
import { badgeMessage, links } from '../notifications/messages.js';
import { notify } from '../notifications/service.js';
import { assertCanAct, assertCanView } from '../recipes/service.js';
import type { CookedInput, CookLogsQuery } from './schemas.js';
import { cookLogInclude, toCookLog, type CookLogDto } from './serializers.js';
import type { z } from 'zod';

export type NoPointsReason = 'OWN_RECIPE' | 'ALREADY_REWARDED' | 'DAILY_LIMIT';

export type CookReward = {
  points: number;
  noPointsReason?: NoPointsReason;
  badges: { id: number; name: string }[];
  rankUp?: { rank: Rank; label: string };
};

export type CookResult = { cookLog: CookLogDto; reward?: CookReward; helpRequestId?: string };

type CookedRecipe = { id: string; authorId: string; difficulty: Difficulty; techniques: { techniqueId: number }[] };

export async function logCook(
  recipeId: string,
  userId: string,
  input: CookedInput,
  file?: { buffer: Buffer; mimetype: string },
): Promise<CookResult> {
  // Poza e dovada că ai gătit (de ea depind punctele); la eșec, nota descrie problema.
  if (input.outcome === 'SUCCESS' && !file) throw badRequest('Adaugă o fotografie cu ce ai gătit');
  if (input.outcome === 'FAILED' && !input.note) throw badRequest('Descrie ce nu a ieșit, ca ceilalți să te poată ajuta');

  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    select: { id: true, authorId: true, title: true, difficulty: true, status: true, visibility: true, techniques: { select: { techniqueId: true } } },
  });
  assertCanAct(recipe, userId);

  // Fișierul se salvează înaintea tranzacției (stocarea nu e tranzacțională) și se șterge dacă tranzacția eșuează.
  const stored = file ? await storage.save(file, 'cooked') : null;
  try {
    return await prisma.$transaction(async (tx) => {
      // Întâi blocăm cei doi utilizatori ale căror puncte se pot schimba, înainte de orice scriere:
      // două „Am gătit-o” simultane ale aceluiași utilizator nu pot trece amândouă de limita
      // zilnică sau de „o singură dată pe rețetă” (vezi lockUsers).
      if (input.outcome === 'SUCCESS') await lockUsers(tx, userId, recipe.authorId);

      const log = await tx.cookLog.create({
        data: {
          recipeId,
          userId,
          outcome: input.outcome,
          note: input.note ?? null,
          photoUrl: stored?.url ?? null,
          photoStorageId: stored?.storageId ?? null,
        },
        include: cookLogInclude,
      });

      if (input.outcome === 'FAILED') {
        const help = await tx.helpRequest.create({
          data: { recipeId, userId, cookLogId: log.id, description: input.note!, photoUrl: log.photoUrl },
          select: { id: true },
        });
        await notifyHelpRequest(tx, { id: help.id, recipeId, description: input.note! }, recipe, userId);
        return { cookLog: toCookLog(log), helpRequestId: help.id };
      }

      await tx.recipe.update({ where: { id: recipeId }, data: { cookedCount: { increment: 1 } } });
      return { cookLog: toCookLog(log), reward: await rewardCook(tx, recipe, userId, log.id) };
    });
  } catch (err) {
    if (stored) await storage.remove(stored.storageId).catch((e) => console.warn('Nu am putut șterge fișierul', stored.storageId, e));
    throw err;
  }
}

/** Se apelează cu cei doi utilizatori deja blocați de logCook. */
async function rewardCook(tx: Tx, recipe: CookedRecipe, userId: string, cookLogId: string): Promise<CookReward> {
  const noPointsReason = await whyNoPoints(tx, recipe, userId, cookLogId);

  const reward: CookReward = { points: 0, badges: [] };
  if (noPointsReason) {
    reward.noPointsReason = noPointsReason;
  } else {
    reward.points = POINTS.cookedRecipe[recipe.difficulty];
    const source = { sourceType: 'CookLog', sourceId: cookLogId } as const;
    const standing = await award(tx, { userId, amount: reward.points, reason: 'COOKED_RECIPE', ...source });
    // Autorul primește puncte doar când le primește și cel care a gătit: altfel gătitul repetat ar aduna puncte.
    await award(tx, {
      userId: recipe.authorId,
      amount: POINTS.recipeCookedByOther,
      reason: 'RECIPE_COOKED_BY_OTHER',
      grantedById: userId,
      ...source,
    });
    if (standing.rankChanged) {
      reward.rankUp = { rank: standing.rank, label: RANKS.find((r) => r.rank === standing.rank)!.label };
    }
  }

  const badges = await checkTechniqueBadges(tx, userId, recipe.techniques.map((t) => t.techniqueId));
  reward.badges = badges.map(({ id, name }) => ({ id, name }));
  await notify(tx, badges.map((b) => ({ userId, type: 'BADGE' as const, message: badgeMessage(b.name), link: links.progress() })));
  return reward;
}

async function whyNoPoints(tx: Tx, recipe: CookedRecipe, userId: string, cookLogId: string): Promise<NoPointsReason | undefined> {
  if (recipe.authorId === userId) return 'OWN_RECIPE';

  const earlier = await tx.cookLog.findMany({ where: { recipeId: recipe.id, userId, id: { not: cookLogId } }, select: { id: true } });
  if (earlier.length) {
    const rewarded = await tx.pointTransaction.count({
      where: { userId, reason: 'COOKED_RECIPE', revokedAt: null, sourceType: 'CookLog', sourceId: { in: earlier.map((l) => l.id) } },
    });
    if (rewarded) return 'ALREADY_REWARDED';
  }

  const recent = await tx.pointTransaction.count({
    where: { userId, reason: 'COOKED_RECIPE', revokedAt: null, createdAt: { gte: last24Hours() } },
  });
  if (recent >= LIMITS.cookedRecipesPerDay) return 'DAILY_LIMIT';
  return undefined;
}

/** Jurnalele reușite și vizibile ale unei rețete, cele mai noi primele. Eșecurile apar în tabul Ajutor. */
export async function listCookLogs(
  recipeId: string,
  viewer: AuthUser | undefined,
  query: z.infer<typeof CookLogsQuery>,
): Promise<Paginated<CookLogDto>> {
  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    select: { authorId: true, status: true, visibility: true, shareToken: true },
  });
  assertCanView(recipe, viewer, query.share);

  const where = { recipeId, outcome: 'SUCCESS', status: 'VISIBLE' } as const;
  const [total, rows] = await Promise.all([
    prisma.cookLog.count({ where }),
    prisma.cookLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: cookLogInclude,
    }),
  ]);
  return { items: rows.map(toCookLog), page: query.page, pageSize: query.pageSize, total };
}

/**
 * Ștergerea unui „Am gătit-o” de către cel care l-a creat: retrage punctele (ale lui și ale autorului).
 * Insignele rămân. Poza rămâne și ea, pentru că o poate folosi cererea de ajutor.
 */
export async function deleteCookLog(id: string, user: AuthUser) {
  const log = await prisma.cookLog.findUnique({ where: { id }, select: { userId: true, recipeId: true, outcome: true, status: true } });
  if (!log || log.status === 'DELETED') throw notFound('Nu am găsit acest „Am gătit-o”');
  if (log.userId !== user.id) throw forbidden('Doar cine a gătit poate șterge acest „Am gătit-o”');

  await prisma.$transaction(async (tx) => {
    // Condiția pe status face ștergerea idempotentă la două cereri simultane.
    const { count } = await tx.cookLog.updateMany({ where: { id, status: log.status }, data: { status: 'DELETED' } });
    if (!count) return;
    await revokeBySource(tx, 'CookLog', id);
    if (log.outcome === 'SUCCESS' && log.status === 'VISIBLE') {
      await tx.recipe.updateMany({ where: { id: log.recipeId, cookedCount: { gt: 0 } }, data: { cookedCount: { decrement: 1 } } });
    }
  });
}
