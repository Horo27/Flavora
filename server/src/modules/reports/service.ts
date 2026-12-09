/**
 * Raportarea conținutului (U16), cu prioritatea calculată la creare (M1, rules.ts → REPORT_PRIORITY).
 * Raportările ajung în coada de moderare (moderation/).
 */
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import type { Report } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../middleware/auth.js';
import { reportPriority } from '../gamification/rules.js';
import { lockUsers } from '../gamification/service.js';
import { assertCanView } from '../recipes/service.js';
import type { ReportInput } from './schemas.js';
import { resolveTarget, type ResolvedTarget } from './targets.js';

export function toReport(r: Report) {
  return {
    id: r.id,
    targetType: r.targetType,
    targetId: r.targetId,
    reason: r.reason,
    details: r.details,
    status: r.status,
    createdAt: r.createdAt,
  };
}
export type ReportDto = ReturnType<typeof toReport>;

const NOT_FOUND = 'Conținutul nu există';

/**
 * Se poate raporta doar ce vede raportorul: conținut vizibil, pe o rețetă vizibilă pe care are voie
 * s-o vadă (cu ?share= la cele „doar cu link”). Altfel 404, ca să nu dezvăluim că există.
 */
function assertReportable(target: ResolvedTarget | null, reporter: AuthUser, share?: string): asserts target {
  if (!target) throw notFound(NOT_FOUND);
  if (target.status !== null && target.status !== 'VISIBLE') throw notFound(NOT_FOUND);
  if (target.parentStatus !== undefined && target.parentStatus !== 'VISIBLE') throw notFound(NOT_FOUND);
  if (target.recipe) {
    if (target.recipe.status !== 'VISIBLE') throw notFound(NOT_FOUND);
    assertCanView(target.recipe, reporter, share);
  }
}

export async function createReport(reporter: AuthUser, input: ReportInput): Promise<ReportDto> {
  const target = await resolveTarget(prisma, input.targetType, input.targetId);
  assertReportable(target, reporter, input.share);
  if (target.authorId === reporter.id) {
    throw badRequest(target.targetType === 'USER' ? 'Nu îți poți raporta propriul cont' : 'Nu îți poți raporta propriul conținut');
  }

  return prisma.$transaction(async (tx) => {
    // Blocăm raportorul: două raportări simultane pe aceeași țintă nu pot trece amândouă de verificarea de mai jos.
    await lockUsers(tx, reporter.id);
    const open = await tx.report.findFirst({
      where: { reporterId: reporter.id, targetType: input.targetType, targetId: input.targetId, status: 'OPEN' },
      select: { id: true },
    });
    if (open) throw conflict('Ai raportat deja acest conținut');

    const { rank } = await tx.user.findUniqueOrThrow({ where: { id: reporter.id }, select: { rank: true } });
    const report = await tx.report.create({
      data: {
        reporterId: reporter.id,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        details: input.details ?? null,
        priority: reportPriority(input.reason, rank),
      },
    });
    return toReport(report);
  });
}
