/**
 * Textele notificărilor de tip REPORT_DECISION (M2): raportorul și autorul află decizia și motivul.
 * Raportorul nu e numit niciodată în mesajul pentru autor.
 */
import type { ModerationAction, ReportTarget } from '../../generated/prisma/enums.js';
import { formatDateTime } from '../../lib/dates.js';
import type { ResolvedTarget } from '../reports/targets.js';

/** „rețeta „Shakshuka””, „comentariul de pe rețeta „Shakshuka””. */
function describe(type: ReportTarget, target: ResolvedTarget | null, own: boolean): string {
  if (!target) return own ? 'conținutul tău' : 'conținutul raportat';
  const recipe = `rețeta „${target.preview.title}”`;
  switch (type) {
    case 'RECIPE':
      return own ? `rețeta ta „${target.preview.title}”` : recipe;
    case 'COOK_LOG':
      return `${own ? '„Am gătit-o”-ul tău' : '„Am gătit-o”-ul'} de pe ${recipe}`;
    case 'COMMENT':
      return `${own ? 'comentariul tău' : 'comentariul'} de pe ${recipe}`;
    case 'HELP_REQUEST':
      return `${own ? 'cererea ta de ajutor' : 'cererea de ajutor'} de pe ${recipe}`;
    case 'HELP_ANSWER':
      return `${own ? 'răspunsul tău' : 'răspunsul'} de pe ${recipe}`;
    case 'USER':
      return own ? 'profilul tău' : `profilul lui ${target.preview.title}`;
  }
}

/** Decizia, cu „conținutul” ca subiect, ca acordul să fie corect la orice tip de țintă. */
function outcome(d: DecisionMessageInput, own: boolean): string {
  const revoked = own && d.pointsRevoked ? ', iar punctele primite pentru el au fost retrase' : '';
  switch (d.action) {
    case 'KEEP':
      return d.targetType === 'USER' ? 'nu am găsit o încălcare a regulilor' : 'nu am găsit o încălcare a regulilor, iar conținutul rămâne publicat';
    case 'HIDE':
      return `conținutul a fost ascuns${revoked}`;
    case 'DELETE':
      return `conținutul a fost șters${revoked}`;
    case 'WARN_AUTHOR':
      return own ? 'primești un avertisment; te rugăm să respecți regulile comunității' : 'autorul a primit un avertisment';
    case 'SUSPEND_USER':
      return own
        ? `contul tău este suspendat până la ${formatDateTime(d.suspendedUntil!)}: poți citi, dar nu poți publica`
        : 'contul autorului a fost suspendat temporar';
  }
}

export type DecisionMessageInput = {
  targetType: ReportTarget;
  target: ResolvedTarget | null;
  action: ModerationAction;
  justification: string;
  suspendedUntil: Date | null;
  pointsRevoked: boolean;
};

export function reporterMessage(d: DecisionMessageInput): string {
  return `Am analizat raportarea ta despre ${describe(d.targetType, d.target, false)}. Decizia: ${outcome(d, false)}. Motivul moderatorului: ${d.justification}`;
}

export function authorMessage(d: DecisionMessageInput): string {
  return `Un moderator a analizat ${describe(d.targetType, d.target, true)}, în urma unei raportări. Decizia: ${outcome(d, true)}. Motiv: ${d.justification}`;
}
