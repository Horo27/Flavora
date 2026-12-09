import type { ModerationAction, ReportTarget } from '../core/api/models';

/** Ca în server (moderation/schemas.ts). */
export const JUSTIFICATION_MIN = 10;
export const JUSTIFICATION_MAX = 1000;
export const SUSPEND_DAYS = { min: 1, max: 30 } as const;

const ALL_ACTIONS: ModerationAction[] = ['KEEP', 'HIDE', 'DELETE', 'WARN_AUTHOR', 'SUSPEND_USER'];

/** Un profil nu poate fi ascuns sau șters, doar păstrat, avertizat sau suspendat. */
export function allowedActions(targetType: ReportTarget, targetExists = true): ModerationAction[] {
  if (!targetExists) return ['KEEP'];
  return targetType === 'USER' ? ['KEEP', 'WARN_AUTHOR', 'SUSPEND_USER'] : ALL_ACTIONS;
}

/** Mesajul de eroare al formularului de decizie, sau '' dacă e valid. */
export function decisionFormError(action: ModerationAction | null, justification: string, suspendDays: number | null): string {
  if (!action) return 'Alege decizia';
  const text = justification.trim();
  if (text.length < JUSTIFICATION_MIN) return `Justificarea trebuie să aibă cel puțin ${JUSTIFICATION_MIN} caractere`;
  if (text.length > JUSTIFICATION_MAX) return `Justificarea poate avea cel mult ${JUSTIFICATION_MAX} de caractere`;
  if (action === 'SUSPEND_USER') {
    if (suspendDays === null || !Number.isInteger(suspendDays) || suspendDays < SUSPEND_DAYS.min || suspendDays > SUSPEND_DAYS.max) {
      return `Alege pentru câte zile (${SUSPEND_DAYS.min}–${SUSPEND_DAYS.max})`;
    }
  }
  return '';
}

/** Linkul din previzualizare („/recipes/x?tab=gatit”), despărțit pentru routerLink. */
export function splitLink(link: string): { path: string; queryParams: Record<string, string> } {
  const [path, query = ''] = link.split('?');
  return { path, queryParams: Object.fromEntries(new URLSearchParams(query)) };
}
