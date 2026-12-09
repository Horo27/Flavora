/**
 * Jurnalul de audit (Q8): cine a făcut ce acțiune de moderare sau de administrare.
 * Se apelează în aceeași tranzacție cu acțiunea, ca jurnalul să nu conțină acțiuni anulate.
 */
import type { Prisma } from '../generated/prisma/client.js';

export type AuditAction =
  | 'MODERATION_DECISION'
  | 'ROLE_CHANGED'
  | 'USER_SUSPENDED'
  | 'USER_UNSUSPENDED'
  | 'CATALOG_CREATED'
  | 'CATALOG_UPDATED'
  | 'CATALOG_DELETED'
  | 'ACCOUNT_DELETED';

export type AuditEntry = {
  /** null doar dacă acțiunea nu are un autor (ex. un job) */
  actorId: string | null;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Prisma.InputJsonValue;
};

export async function audit(tx: Prisma.TransactionClient, entry: AuditEntry) {
  await tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      metadata: entry.metadata,
    },
  });
}
