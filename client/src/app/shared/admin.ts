import type { AuditEntry, ModerationAction, Rank, ReportTarget, Role } from '../core/api/models';
import { CATALOG_LABELS, countText, MODERATION_ACTION_LABELS, REPORT_KIND_LABELS, ROLE_LABELS } from './labels';
import { JUSTIFICATION_MAX, JUSTIFICATION_MIN, SUSPEND_DAYS } from './moderation';

const RANK_ORDER: Rank[] = ['INCEPATOR', 'AJUTOR_DE_BUCATAR', 'BUCATAR', 'SOUS_CHEF', 'BUCATAR_SEF'];

/** Doar un Bucătar-șef poate fi numit Influencer (serverul verifică la fel). */
export function canBeInfluencer(rank: Rank): boolean {
  return RANK_ORDER.indexOf(rank) >= RANK_ORDER.indexOf('BUCATAR_SEF');
}

/** Mesajul de eroare al formularului de suspendare, sau '' dacă e valid. Limitele sunt cele din moderare. */
export function suspensionFormError(days: number | null, reason: string): string {
  if (days === null || !Number.isInteger(days) || days < SUSPEND_DAYS.min || days > SUSPEND_DAYS.max) {
    return `Alege pentru câte zile (${SUSPEND_DAYS.min}–${SUSPEND_DAYS.max})`;
  }
  const text = reason.trim();
  if (text.length < JUSTIFICATION_MIN) return `Motivul trebuie să aibă cel puțin ${JUSTIFICATION_MIN} caractere`;
  if (text.length > JUSTIFICATION_MAX) return `Motivul poate avea cel mult ${JUSTIFICATION_MAX} de caractere`;
  return '';
}

export const CATALOG_NAME_MAX = 60;
export const CATALOG_DESCRIPTION_MAX = 500;
const GRAMS_LIMITS = [
  ['gramsPerMl', 'Densitatea (g/ml)', 10],
  ['gramsPerPiece', 'Greutatea unei bucăți', 5000],
] as const;

/** Validarea formularului de catalog, ca în server (admin/schemas.ts). Mesajul de eroare sau ''. */
export function catalogFormError(input: { name: string; gramsPerMl?: number | null; gramsPerPiece?: number | null }): string {
  const name = input.name.trim();
  if (name.length < 2) return 'Numele trebuie să aibă cel puțin 2 caractere';
  if (name.length > CATALOG_NAME_MAX) return `Numele poate avea cel mult ${CATALOG_NAME_MAX} de caractere`;
  // ca slugify: fără diacritice trebuie să rămână măcar o literă sau o cifră
  if (!/[a-z0-9]/i.test(name.normalize('NFD').replace(/[̀-ͯ]/g, ''))) return 'Numele trebuie să conțină litere sau cifre';
  for (const [key, label, max] of GRAMS_LIMITS) {
    const value = input[key];
    if (value === null || value === undefined) continue;
    if (!(value > 0)) return `${label} trebuie să fie mai mare decât 0`;
    if (value > max) return `${label} poate fi cel mult ${max}`;
  }
  return '';
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** O intrare din jurnal, pe două rânduri: ce s-a întâmplat și detaliile. */
export function auditSummary(e: AuditEntry): { title: string; detail: string } {
  const m = e.metadata ?? {};
  const str = (key: string) => (typeof m[key] === 'string' ? (m[key] as string) : '');
  const num = (key: string) => (typeof m[key] === 'number' ? (m[key] as number) : 0);
  const who = e.target?.title ?? 'Cont necunoscut';

  switch (e.action) {
    case 'MODERATION_DECISION': {
      const action = MODERATION_ACTION_LABELS[str('decision') as ModerationAction]?.label ?? str('decision');
      const kind = REPORT_KIND_LABELS[e.targetType as ReportTarget] ?? 'Conținut';
      const target = e.target ? `${kind}: „${e.target.title}”${e.target.author ? ` de ${e.target.author}` : ''}` : `${kind} care nu mai există`;
      return { title: `Decizie de moderare: ${action}`, detail: `${target}. Motiv: ${str('justification')}` };
    }
    case 'ROLE_CHANGED':
      return { title: `Rol schimbat: ${ROLE_LABELS[str('from') as Role] ?? str('from')} → ${ROLE_LABELS[str('to') as Role] ?? str('to')}`, detail: who };
    case 'USER_SUSPENDED':
      return { title: `Cont suspendat pentru ${countText(num('days'), 'zi', 'zile')}`, detail: `${who}. Motiv: ${str('reason')}` };
    case 'USER_UNSUSPENDED':
      return { title: 'Suspendare ridicată', detail: who };
    case 'CATALOG_CREATED':
    case 'CATALOG_UPDATED':
    case 'CATALOG_DELETED': {
      const kind = Object.values(CATALOG_LABELS).find((k) => k.auditType === e.targetType);
      const one = capitalize(kind?.one ?? 'elementul');
      const f = kind?.feminine ?? false;
      const name = str('name');
      if (e.action === 'CATALOG_CREATED') return { title: `${one} „${name}” a fost ${f ? 'adăugată' : 'adăugat'}`, detail: 'Catalog' };
      if (e.action === 'CATALOG_DELETED') return { title: `${one} „${name}” a fost ${f ? 'ștearsă' : 'șters'}`, detail: 'Catalog' };
      const previous = str('previousName');
      if (previous && previous !== name) return { title: `${one} „${previous}” a fost ${f ? 'redenumită' : 'redenumit'} „${name}”`, detail: 'Catalog' };
      return { title: `${one} „${name}” a fost ${f ? 'modificată' : 'modificat'}`, detail: 'Catalog' };
    }
    case 'ACCOUNT_DELETED':
      return {
        title: 'Un utilizator și-a șters contul',
        detail: `${countText(num('recipesKept'), 'rețetă publică păstrată', 'rețete publice păstrate')}, ${countText(num('privateRecipesDeleted'), 'rețetă privată ștearsă', 'rețete private șterse')}`,
      };
    default:
      return { title: e.action, detail: who };
  }
}
