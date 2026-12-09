import type { ReportReason } from '../core/api/models';

/** Ca în server (reports/schemas.ts). */
export const REPORT_DETAILS_MAX = 1000;

/** Mesajul de eroare al formularului de raportare, sau '' dacă e valid. */
export function reportFormError(reason: ReportReason | null, details: string): string {
  if (!reason) return 'Alege motivul raportării';
  const text = details.trim();
  if (reason === 'OTHER' && !text) return 'Descrie problema';
  if (text.length > REPORT_DETAILS_MAX) return `Detaliile pot avea cel mult ${REPORT_DETAILS_MAX} de caractere`;
  return '';
}
