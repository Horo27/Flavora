/**
 * Registrul de puncte și insignele (U12). Regulile (valori, limite, praguri) sunt în rules.ts,
 * iar explicațiile sunt în docs/gamification.md.
 *
 * Toate funcțiile primesc clientul tranzacției și se apelează în aceeași tranzacție cu acțiunea
 * care le declanșează: prisma.$transaction(async (tx) => { ...; await award(tx, ...) }).
 * Nu folosesc `prisma` global, ca o eroare să anuleze și acțiunea, și punctele.
 */
import { Prisma } from '../../generated/prisma/client.js';
import type { PointReason, Rank } from '../../generated/prisma/enums.js';
import { rankForPoints } from './rules.js';

export type Tx = Prisma.TransactionClient;

/** Ce a generat o tranzacție de puncte; după (sourceType, sourceId) se retrag punctele. */
export type PointSourceType = 'CookLog' | 'HelpAnswer' | 'Seed';

export type AwardInput = {
  userId: string;
  amount: number;
  reason: PointReason;
  sourceType: PointSourceType;
  sourceId: string;
  /** cine a acordat punctele (pentru limita de sfaturi utile pe aceeași pereche) */
  grantedById?: string;
};

export type UserStanding = { points: number; rank: Rank; rankChanged: boolean };

/**
 * Blochează rândul utilizatorului până la finalul tranzacției. Două tranzacții care ating
 * punctele aceluiași utilizator se execută astfel una după alta: altfel, fiecare ar calcula
 * suma fără rândul celeilalte, iar ultima ar suprascrie cache-ul cu o valoare greșită.
 * Apelează-l înainte să verifici o limită (ex. 5 „Am gătit-o” punctate pe zi).
 */
export async function lockUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

/** points = suma tranzacțiilor nerevocate; rank = rangul corespunzător. */
export async function recomputeUser(tx: Tx, userId: string): Promise<UserStanding> {
  await lockUser(tx, userId);
  const before = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { rank: true } });
  const sum = await tx.pointTransaction.aggregate({ where: { userId, revokedAt: null }, _sum: { amount: true } });
  const points = sum._sum.amount ?? 0;
  const rank = rankForPoints(points);
  await tx.user.update({ where: { id: userId }, data: { points, rank } });
  return { points, rank, rankChanged: rank !== before.rank };
}

export async function award(tx: Tx, input: AwardInput): Promise<UserStanding> {
  await tx.pointTransaction.create({
    data: {
      userId: input.userId,
      amount: input.amount,
      reason: input.reason,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      grantedById: input.grantedById ?? null,
    },
  });
  return recomputeUser(tx, input.userId);
}

/**
 * Retrage toate punctele încă active generate de o sursă (ștergerea unui „Am gătit-o”,
 * iar mai târziu moderarea, M5) și recalculează fiecare utilizator afectat.
 * Întoarce utilizatorii afectați.
 */
export async function revokeBySource(tx: Tx, sourceType: PointSourceType, sourceId: string): Promise<string[]> {
  const where = { sourceType, sourceId, revokedAt: null };
  const active = await tx.pointTransaction.findMany({ where, select: { userId: true } });
  if (!active.length) return [];
  await tx.pointTransaction.updateMany({ where, data: { revokedAt: new Date() } });
  const userIds = [...new Set(active.map((t) => t.userId))].sort(); // ordine fixă la blocare
  for (const userId of userIds) await recomputeUser(tx, userId);
  return userIds;
}

/**
 * Pentru fiecare tehnică: câte rețete distincte, care nu sunt ale utilizatorului, a gătit cu succes
 * (cel puțin un „Am gătit-o” SUCCESS și VISIBLE). Fără `techniqueIds` întoarce toate tehnicile
 * la care numărul e > 0. Aceeași regulă servește la acordarea insignelor și la tabul Progres.
 */
export async function techniqueCookCounts(tx: Tx, userId: string, techniqueIds?: number[]): Promise<Map<number, number>> {
  if (techniqueIds && !techniqueIds.length) return new Map();
  const filter = techniqueIds ? Prisma.sql`AND rt."techniqueId" IN (${Prisma.join(techniqueIds)})` : Prisma.empty;
  const rows = await tx.$queryRaw<{ techniqueId: number; count: number }[]>`
    SELECT rt."techniqueId" AS "techniqueId", COUNT(DISTINCT r.id)::int AS count
    FROM "RecipeTechnique" rt
    JOIN "Recipe" r ON r.id = rt."recipeId"
    WHERE r."authorId" <> ${userId}
      AND EXISTS (
        SELECT 1 FROM "CookLog" c
        WHERE c."recipeId" = r.id AND c."userId" = ${userId} AND c.outcome = 'SUCCESS' AND c.status = 'VISIBLE'
      )
      ${filter}
    GROUP BY rt."techniqueId"`;
  return new Map(rows.map((r) => [r.techniqueId, r.count]));
}

export type NewBadge = { id: number; name: string; tier: string | null; techniqueId: number | null };

/**
 * Acordă insignele pe tehnici al căror prag a fost atins și întoarce doar insignele noi,
 * ca să poată fi anunțate. Insignele nu se retrag dacă un „Am gătit-o” e șters ulterior.
 */
export async function checkTechniqueBadges(tx: Tx, userId: string, techniqueIds: number[]): Promise<NewBadge[]> {
  const counts = await techniqueCookCounts(tx, userId, techniqueIds);
  if (!counts.size) return [];

  const reached = await tx.badge.findMany({
    where: {
      kind: 'TECHNIQUE',
      OR: [...counts].map(([techniqueId, count]) => ({ techniqueId, threshold: { lte: count } })),
    },
    select: { id: true, name: true, tier: true, techniqueId: true, threshold: true },
    orderBy: [{ techniqueId: 'asc' }, { threshold: 'asc' }],
  });
  if (!reached.length) return [];

  const owned = new Set(
    (await tx.userBadge.findMany({ where: { userId, badgeId: { in: reached.map((b) => b.id) } }, select: { badgeId: true } })).map(
      (b) => b.badgeId,
    ),
  );
  const fresh = reached.filter((b) => !owned.has(b.id));
  if (!fresh.length) return [];

  await tx.userBadge.createMany({ data: fresh.map((b) => ({ userId, badgeId: b.id })), skipDuplicates: true });
  return fresh.map(({ id, name, tier, techniqueId }) => ({ id, name, tier, techniqueId }));
}
