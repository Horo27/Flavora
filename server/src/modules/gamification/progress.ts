/**
 * Datele pentru tabul „Progres” din profil (U12): rangul, cât mai e până la următorul,
 * insignele pe tehnici și ultimele tranzacții de puncte. Doar citiri.
 */
import { prisma } from '../../lib/prisma.js';
import { RANKS } from './rules.js';
import { techniqueCookCounts } from './service.js';

const TIER_ORDER = { BRONZE: 0, SILVER: 1, GOLD: 2 } as const;
const HISTORY_SIZE = 20;

export async function getProgress(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { points: true, rank: true } });

  const currentIndex = RANKS.findIndex((r) => r.rank === user.rank);
  const next = RANKS[currentIndex + 1];

  const [techniques, owned, counts, transactions] = await Promise.all([
    prisma.technique.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        badges: { where: { kind: 'TECHNIQUE' }, select: { id: true, name: true, tier: true, threshold: true } },
      },
    }),
    prisma.userBadge.findMany({ where: { userId, badge: { kind: 'TECHNIQUE' } }, select: { badgeId: true, awardedAt: true } }),
    techniqueCookCounts(prisma, userId),
    prisma.pointTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_SIZE,
      select: { id: true, amount: true, reason: true, sourceType: true, sourceId: true, revokedAt: true, createdAt: true },
    }),
  ]);

  const awardedAt = new Map(owned.map((b) => [b.badgeId, b.awardedAt]));
  const recipes = await recipesForTransactions(transactions);

  return {
    points: user.points,
    rank: user.rank,
    rankLabel: RANKS[currentIndex]?.label ?? user.rank,
    nextRank: next
      ? { rank: next.rank, label: next.label, minPoints: next.minPoints, unlocks: next.unlocks, pointsToGo: Math.max(0, next.minPoints - user.points) }
      : null,
    techniques: techniques.map((t) => ({
      id: t.id,
      name: t.name,
      recipesCooked: counts.get(t.id) ?? 0,
      tiers: t.badges
        .filter((b) => b.tier && b.threshold != null)
        .sort((a, b) => TIER_ORDER[a.tier!] - TIER_ORDER[b.tier!])
        .map((b) => ({ badgeId: b.id, name: b.name, tier: b.tier!, threshold: b.threshold!, awardedAt: awardedAt.get(b.id) ?? null })),
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      amount: t.amount,
      reason: t.reason,
      createdAt: t.createdAt,
      revoked: t.revokedAt !== null,
      recipe: (t.sourceId && recipes.get(`${t.sourceType}:${t.sourceId}`)) || null,
    })),
  };
}

type TxRow = { sourceType: string | null; sourceId: string | null };

/**
 * Rețeta de care ține fiecare tranzacție, pentru sursele „CookLog”, „HelpAnswer” și „Like”
 * (la „Like”, sourceId = „<userId>:<recipeId>”). Cheia: „sourceType:sourceId”.
 */
async function recipesForTransactions(rows: TxRow[]) {
  const ids = (type: string) => [...new Set(rows.filter((r) => r.sourceType === type && r.sourceId).map((r) => r.sourceId!))];
  const likeRecipeId = (sourceId: string) => sourceId.slice(sourceId.indexOf(':') + 1);
  const recipe = { select: { id: true, title: true } } as const;
  const [cookLogs, answers, liked] = await Promise.all([
    prisma.cookLog.findMany({ where: { id: { in: ids('CookLog') } }, select: { id: true, recipe } }),
    prisma.helpAnswer.findMany({ where: { id: { in: ids('HelpAnswer') } }, select: { id: true, helpRequest: { select: { recipe } } } }),
    prisma.recipe.findMany({ where: { id: { in: ids('Like').map(likeRecipeId) } }, select: { id: true, title: true } }),
  ]);
  const map = new Map<string, { id: string; title: string }>();
  for (const c of cookLogs) map.set(`CookLog:${c.id}`, c.recipe);
  for (const a of answers) map.set(`HelpAnswer:${a.id}`, a.helpRequest.recipe);
  const likedById = new Map(liked.map((r) => [r.id, r]));
  for (const sourceId of ids('Like')) {
    const r = likedById.get(likeRecipeId(sourceId));
    if (r) map.set(`Like:${sourceId}`, r);
  }
  return map;
}
