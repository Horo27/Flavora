/**
 * Panoul administratorului (A1, Q8): conturile, rolul de Influencer, suspendările și jurnalul de audit.
 * Fiecare schimbare se scrie în jurnal, în aceeași tranzacție.
 */
import type { z } from 'zod';
import type { ReportTarget, Role } from '../../generated/prisma/enums.js';
import { audit } from '../../lib/audit.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { countText } from '../../lib/text.js';
import { RANKS } from '../gamification/rules.js';
import { lockUsers, type Tx } from '../gamification/service.js';
import { resolveTarget } from '../reports/targets.js';
import type { RoleBody, SearchQuery, SuspensionBody } from './schemas.js';
import { toAdminUser } from './serializers.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const INFLUENCER_MIN_RANK = 'BUCATAR_SEF';

export async function listUsers(query: z.infer<typeof SearchQuery>): Promise<Paginated<ReturnType<typeof toAdminUser>>> {
  const where = {
    deletedAt: null,
    ...(query.q && {
      OR: [{ username: { contains: query.q, mode: 'insensitive' as const } }, { displayName: { contains: query.q, mode: 'insensitive' as const } }],
    }),
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, orderBy: { username: 'asc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
  ]);
  return { items: users.map((u) => toAdminUser(u)), page: query.page, pageSize: query.pageSize, total };
}

/** Contul pe care se face acțiunea, blocat până la sfârșitul tranzacției. Conturile ADMIN nu se modifică. */
async function lockedAccount(tx: Tx, userId: string, adminMessage: string) {
  await lockUsers(tx, userId);
  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) throw notFound('Utilizatorul nu există');
  if (user.role === 'ADMIN') throw forbidden(adminMessage);
  return user;
}

/** Numirea ca Influencer (moderator) și retragerea ei. Doar de la rangul Bucătar-șef. */
export async function setRole(adminId: string, userId: string, { role }: z.infer<typeof RoleBody>) {
  return prisma.$transaction(async (tx) => {
    const user = await lockedAccount(tx, userId, 'Rolul unui administrator nu se schimbă din aplicație');
    if (user.role === role) return toAdminUser(user);

    if (role === 'INFLUENCER') {
      const index = (rank: string) => RANKS.findIndex((r) => r.rank === rank);
      if (index(user.rank) < index(INFLUENCER_MIN_RANK)) {
        const min = RANKS[index(INFLUENCER_MIN_RANK)];
        const current = RANKS[index(user.rank)];
        throw badRequest(
          `Rolul de Influencer se dă doar de la rangul ${min.label} (${countText(min.minPoints, 'punct', 'puncte')}). ${user.displayName} are rangul ${current.label}, cu ${countText(user.points, 'punct', 'puncte')}.`,
        );
      }
    }

    const updated = await tx.user.update({ where: { id: userId }, data: { role: role as Role } });
    await audit(tx, { actorId: adminId, action: 'ROLE_CHANGED', targetType: 'User', targetId: userId, metadata: { from: user.role, to: role } });
    return toAdminUser(updated);
  });
}

/**
 * Suspendarea dată de administrator: durata aleasă, de acum, chiar dacă înlocuiește una mai lungă
 * (spre deosebire de coada de moderare, adminul poate și scurta o suspendare).
 */
export async function suspendUser(adminId: string, userId: string, input: z.infer<typeof SuspensionBody>) {
  if (adminId === userId) throw forbidden('Nu îți poți suspenda propriul cont');
  return prisma.$transaction(async (tx) => {
    await lockedAccount(tx, userId, 'Un administrator nu poate fi suspendat');
    const until = new Date(Date.now() + input.days * DAY_MS);
    const updated = await tx.user.update({ where: { id: userId }, data: { suspendedUntil: until } });
    await audit(tx, {
      actorId: adminId,
      action: 'USER_SUSPENDED',
      targetType: 'User',
      targetId: userId,
      metadata: { days: input.days, reason: input.reason, suspendedUntil: until.toISOString() },
    });
    return toAdminUser(updated);
  });
}

/** Idempotent: dacă nu e suspendat, nu schimbă nimic și nu scrie în jurnal. */
export async function liftSuspension(adminId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const user = await lockedAccount(tx, userId, 'Un administrator nu poate fi suspendat');
    if (!user.suspendedUntil || user.suspendedUntil <= new Date()) return toAdminUser(user);
    const updated = await tx.user.update({ where: { id: userId }, data: { suspendedUntil: null } });
    await audit(tx, {
      actorId: adminId,
      action: 'USER_UNSUSPENDED',
      targetType: 'User',
      targetId: userId,
      metadata: { wasSuspendedUntil: user.suspendedUntil.toISOString() },
    });
    return toAdminUser(updated);
  });
}

// ───────────── Jurnalul (Q8) ─────────────

const REPORT_TARGETS = new Set<string>(['RECIPE', 'COOK_LOG', 'COMMENT', 'HELP_REQUEST', 'HELP_ANSWER', 'USER']);

/** Despre ce e o intrare: numele de acum al țintei (un cont șters apare „Cont șters”). */
type AuditTarget = { title: string; author: string | null; link: string | null };

async function auditTarget(targetType: string | null, targetId: string | null, metadata: unknown): Promise<AuditTarget | null> {
  if (!targetType || !targetId) return null;
  if (targetType === 'User') {
    const u = await prisma.user.findUnique({ where: { id: targetId }, select: { username: true, displayName: true, deletedAt: true } });
    if (!u) return null;
    return u.deletedAt ? { title: 'Cont șters', author: null, link: null } : { title: u.displayName, author: null, link: `/u/${u.username}` };
  }
  if (REPORT_TARGETS.has(targetType)) {
    const t = await resolveTarget(prisma, targetType as ReportTarget, targetId);
    return t && { title: t.preview.title, author: targetType === 'USER' ? null : t.preview.author.displayName, link: t.preview.link };
  }
  // catalogul: numele de la momentul acțiunii (elementul poate fi între timp redenumit sau șters)
  const name = (metadata as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? { title: name, author: null, link: null } : null;
}

export async function listAudit(query: z.infer<typeof SearchQuery>) {
  const [total, rows] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: { actor: { select: { id: true, username: true, displayName: true } } },
    }),
  ]);
  const items = [];
  // secvențial: cel mult o pagină de intrări
  for (const row of rows) {
    items.push({
      id: row.id,
      action: row.action,
      actor: row.actor,
      targetType: row.targetType,
      targetId: row.targetId,
      target: await auditTarget(row.targetType, row.targetId, row.metadata),
      metadata: row.metadata,
      createdAt: row.createdAt,
    });
  }
  return { items, page: query.page, pageSize: query.pageSize, total };
}
