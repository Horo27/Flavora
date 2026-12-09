/**
 * Coada de moderare (M1, M2, M4): raportările grupate pe țintă și decizia motivată a unui moderator
 * (Influencer sau administrator), comunicată raportorilor și autorului.
 */
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import type { ContentStatus, ModerationAction, ReportReason, ReportStatus, ReportTarget } from '../../generated/prisma/enums.js';
import type { AuthUser } from '../../middleware/auth.js';
import { lockUsers, revokeBySource, type PointSourceType, type Tx } from '../gamification/service.js';
import { notify } from '../notifications/service.js';
import { REPORT_PRIORITY } from '../gamification/rules.js';
import { resolveTarget, type ResolvedTarget, type TargetPreview } from '../reports/targets.js';
import { authorMessage, reporterMessage } from './messages.js';
import { USER_TARGET_ACTIONS, type DecisionInput, type QueueQuery } from './schemas.js';
import type { z } from 'zod';

export type QueueReport = { id: string; reason: ReportReason; details: string | null; priority: number; createdAt: Date };

export type QueueGroup = {
  targetType: ReportTarget;
  targetId: string;
  /** prioritatea maximă din grup */
  priority: number;
  reportsCount: number;
  /** motivele distincte, de la cel mai grav */
  reasons: ReportReason[];
  oldestAt: Date;
  /** raportarea pe care se ia decizia (cea mai prioritară, apoi cea mai veche); decizia le închide pe toate */
  reportId: string;
  reports: QueueReport[];
  /** null dacă ținta nu mai există */
  target: { status: ContentStatus | null; preview: TargetPreview } | null;
};

const reasonRank = (r: ReportReason) => -REPORT_PRIORITY.reason[r];

/**
 * Raportările grupate pe țintă, ordonate după prioritatea maximă (descrescător), apoi după cea mai veche
 * raportare (cele mai vechi primele). Raportorii nu apar: moderatorii judecă conținutul, nu pe cine l-a raportat.
 */
export async function listQueue(query: z.infer<typeof QueueQuery>): Promise<Paginated<QueueGroup>> {
  const where = { status: query.status as ReportStatus };
  const [all, groups] = await Promise.all([
    prisma.report.groupBy({ by: ['targetType', 'targetId'], where }),
    prisma.report.groupBy({
      by: ['targetType', 'targetId'],
      where,
      _max: { priority: true },
      _min: { createdAt: true },
      _count: { _all: true },
      orderBy: [{ _max: { priority: 'desc' } }, { _min: { createdAt: 'asc' } }, { targetId: 'asc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  if (!groups.length) return { items: [], page: query.page, pageSize: query.pageSize, total: all.length };

  const reports = await prisma.report.findMany({
    where: { ...where, OR: groups.map((g) => ({ targetType: g.targetType, targetId: g.targetId })) },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, targetType: true, targetId: true, reason: true, details: true, priority: true, createdAt: true },
  });

  const items: QueueGroup[] = [];
  for (const g of groups) {
    const own = reports.filter((r) => r.targetType === g.targetType && r.targetId === g.targetId);
    const target = await resolveTarget(prisma, g.targetType, g.targetId);
    items.push({
      targetType: g.targetType,
      targetId: g.targetId,
      priority: g._max.priority ?? 0,
      reportsCount: g._count._all,
      reasons: [...new Set(own.map((r) => r.reason))].sort((a, b) => reasonRank(a) - reasonRank(b)),
      oldestAt: g._min.createdAt!,
      reportId: own[0].id,
      reports: own.map(({ id, reason, details, priority, createdAt }) => ({ id, reason, details, priority, createdAt })),
      target: target && { status: target.status, preview: target.preview },
    });
  }
  return { items, page: query.page, pageSize: query.pageSize, total: all.length };
}

/** Sursa punctelor legate de țintă, care se retrag la ascundere sau ștergere (M5). */
const POINT_SOURCES: Partial<Record<ReportTarget, PointSourceType>> = { COOK_LOG: 'CookLog', HELP_ANSWER: 'HelpAnswer' };

export type DecisionResult = {
  decision: { id: string; reportId: string; action: ModerationAction; justification: string; suspendDays: number | null; createdAt: Date };
  /** câte raportări deschise pe aceeași țintă s-au închis */
  closedReports: number;
};

export async function decide(reportId: string, moderator: AuthUser, input: DecisionInput): Promise<DecisionResult> {
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) throw notFound('Raportarea nu există');
  if (report.status !== 'OPEN') throw conflict('Raportarea a fost deja închisă');

  const target = await resolveTarget(prisma, report.targetType, report.targetId);
  if (report.targetType === 'USER' && !USER_TARGET_ACTIONS.includes(input.action)) {
    throw badRequest('Pentru un profil poți doar să păstrezi, să avertizezi sau să suspenzi');
  }
  if (!target && input.action !== 'KEEP') throw badRequest('Conținutul nu mai există; poți doar să închizi raportarea (Păstrează)');
  if (target?.authorId === moderator.id) throw forbidden('Nu poți decide asupra propriului conținut sau a propriului cont');
  if (input.action === 'SUSPEND_USER') {
    const author = await prisma.user.findUniqueOrThrow({ where: { id: target!.authorId }, select: { role: true } });
    if (author.role === 'ADMIN') throw forbidden('Un administrator nu poate fi suspendat');
  }

  return prisma.$transaction(async (tx) => {
    // Raportările deschise pe țintă, blocate în ordinea id-urilor: două decizii simultane pe aceeași țintă
    // trec una după alta, iar a doua găsește raportările deja închise.
    const open = await tx.$queryRaw<{ id: string; reporterId: string }[]>`
      SELECT id, "reporterId" FROM "Report"
      WHERE "targetType" = ${report.targetType}::"ReportTarget" AND "targetId" = ${report.targetId} AND status = 'OPEN'
      ORDER BY id FOR UPDATE`;
    if (!open.some((r) => r.id === reportId)) throw conflict('Raportarea a fost deja închisă');

    let pointsRevoked = false;
    if (target && (input.action === 'HIDE' || input.action === 'DELETE')) {
      const source = POINT_SOURCES[target.targetType];
      if (source) {
        // cei care au puncte din această sursă (la „Am gătit-o”: cel care a gătit și autorul rețetei), blocați înaintea scrierilor
        const holders = await tx.pointTransaction.findMany({ where: { sourceType: source, sourceId: target.targetId, revokedAt: null }, select: { userId: true } });
        await lockUsers(tx, ...holders.map((h) => h.userId));
      }
      await removeContent(tx, target, input.action);
      if (source) pointsRevoked = (await revokeBySource(tx, source, target.targetId)).includes(target.authorId);
    }

    let suspendedUntil: Date | null = null;
    if (input.action === 'SUSPEND_USER') suspendedUntil = await suspend(tx, target!.authorId, input.suspendDays!);

    const ids = open.map((r) => r.id);
    await tx.report.updateMany({
      where: { id: { in: ids } },
      data: { status: input.action === 'KEEP' ? 'DISMISSED' : 'RESOLVED', resolvedAt: new Date() },
    });
    const decision = await tx.moderationDecision.create({
      data: {
        reportId,
        moderatorId: moderator.id,
        action: input.action,
        justification: input.justification,
        suspendDays: input.action === 'SUSPEND_USER' ? input.suspendDays! : null,
      },
    });
    await audit(tx, {
      actorId: moderator.id,
      action: 'MODERATION_DECISION',
      targetType: report.targetType,
      targetId: report.targetId,
      metadata: {
        decision: input.action,
        justification: input.justification,
        reportIds: ids,
        ...(input.action === 'SUSPEND_USER' && { suspendDays: input.suspendDays!, suspendedUntil: suspendedUntil!.toISOString() }),
        ...(pointsRevoked && { pointsRevoked }),
      },
    });

    const message = { targetType: report.targetType, target, action: input.action, justification: input.justification, suspendedUntil, pointsRevoked };
    const link = target && !(target.targetType === 'RECIPE' && (input.action === 'HIDE' || input.action === 'DELETE')) ? target.preview.link : null;
    const reporters = [...new Set(open.map((r) => r.reporterId))].filter((id) => id !== moderator.id);
    await notify(tx, [
      ...reporters.map((userId) => ({ userId, type: 'REPORT_DECISION' as const, message: reporterMessage(message), link })),
      ...(target ? [{ userId: target.authorId, type: 'REPORT_DECISION' as const, message: authorMessage(message), link }] : []),
    ]);

    return {
      decision: {
        id: decision.id,
        reportId: decision.reportId,
        action: decision.action,
        justification: decision.justification,
        suspendDays: decision.suspendDays,
        createdAt: decision.createdAt,
      },
      closedReports: ids.length,
    };
  });
}

/**
 * Ascunde sau șterge ținta. Un conținut deja șters de autor rămâne șters. La un „Am gătit-o” reușit
 * și încă vizibil scade și numărul de pe rețetă, ca în deleteCookLog (cooking/service.ts).
 */
async function removeContent(tx: Tx, target: ResolvedTarget, action: 'HIDE' | 'DELETE') {
  const id = target.targetId;
  const next = (current: ContentStatus): ContentStatus => (action === 'DELETE' || current === 'DELETED' ? 'DELETED' : 'HIDDEN');
  switch (target.targetType) {
    case 'RECIPE': {
      const { status } = await tx.recipe.findUniqueOrThrow({ where: { id }, select: { status: true } });
      await tx.recipe.update({ where: { id }, data: { status: next(status) } });
      return;
    }
    case 'COOK_LOG': {
      const log = await tx.cookLog.findUniqueOrThrow({ where: { id }, select: { status: true, outcome: true, recipeId: true } });
      // condiția pe status: o ștergere simultană făcută de autor nu scade numărul de două ori
      const { count } = await tx.cookLog.updateMany({ where: { id, status: log.status }, data: { status: next(log.status) } });
      if (count && log.outcome === 'SUCCESS' && log.status === 'VISIBLE') {
        await tx.recipe.updateMany({ where: { id: log.recipeId, cookedCount: { gt: 0 } }, data: { cookedCount: { decrement: 1 } } });
      }
      return;
    }
    case 'COMMENT': {
      const { status } = await tx.comment.findUniqueOrThrow({ where: { id }, select: { status: true } });
      await tx.comment.update({ where: { id }, data: { status: next(status) } });
      return;
    }
    case 'HELP_REQUEST': {
      const { status } = await tx.helpRequest.findUniqueOrThrow({ where: { id }, select: { status: true } });
      await tx.helpRequest.update({ where: { id }, data: { status: next(status) } });
      return;
    }
    case 'HELP_ANSWER': {
      const { status } = await tx.helpAnswer.findUniqueOrThrow({ where: { id }, select: { status: true } });
      await tx.helpAnswer.update({ where: { id }, data: { status: next(status) } });
      return;
    }
    case 'USER':
      throw badRequest('Un profil nu poate fi ascuns sau șters din coada de moderare');
  }
}

/** Suspendarea (M4): o suspendare mai lungă, deja în curs, nu se scurtează. */
async function suspend(tx: Tx, userId: string, days: number): Promise<Date> {
  const { suspendedUntil: current } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { suspendedUntil: true } });
  const proposed = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const until = current && current > proposed ? current : proposed;
  await tx.user.update({ where: { id: userId }, data: { suspendedUntil: until } });
  return until;
}
