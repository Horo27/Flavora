import type {
  BadgeTier, CatalogKind, ContentStatus, Difficulty, FridgeRecipe, ModerationAction, NoPointsReason, PointReason, ReportReason, ReportTarget,
  Role, Unit, Visibility,
} from '../core/api/models';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { EASY: 'Ușor', MEDIUM: 'Mediu', HARD: 'Greu' };
export const DIFFICULTIES = Object.keys(DIFFICULTY_LABELS) as Difficulty[];

/** Opțiunile filtrului „Timp maxim”, în minute. */
export const TIME_LIMITS: { minutes: number; label: string }[] = [
  { minutes: 15, label: 'sub 15 min' },
  { minutes: 30, label: 'sub 30 min' },
  { minutes: 60, label: 'sub 1 oră' },
  { minutes: 120, label: 'sub 2 ore' },
];

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  PUBLIC: 'Publică – o vede toată lumea',
  UNLISTED: 'Doar cu link – pentru familie și prieteni',
  PRIVATE: 'Privată – doar eu',
};

export const UNIT_LABELS: Record<Unit, string> = {
  G: 'g',
  KG: 'kg',
  ML: 'ml',
  L: 'l',
  CUP: 'cană',
  TBSP: 'lingură',
  TSP: 'linguriță',
  GLASS: 'pahar',
  PIECE: 'buc.',
  PINCH: 'vârf de cuțit',
  TO_TASTE: 'după gust',
};

export const UNITS = Object.keys(UNIT_LABELS) as Unit[];
export const UNITS_WITHOUT_QUANTITY: Unit[] = ['TO_TASTE', 'PINCH'];

/** În română, numerele întregi terminate în 00 sau în 20–99 cer „de”: „20 de linguri”, „101 linguri”. */
export function needsDe(n: number): boolean {
  if (!Number.isInteger(n) || n === 0) return false;
  const lastTwo = Math.abs(n) % 100;
  return lastTwo === 0 || lastTwo >= 20;
}

/** „1 porție”, „4 porții”, „20 de porții”. */
export function countText(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${needsDe(n) ? 'de ' : ''}${many}`;
}

/** „1 a gătit-o”, „2 au gătit-o” (U9). */
export function cookedCountText(n: number): string {
  return `${n} ${n === 1 ? 'a' : 'au'} gătit-o`;
}

const MAX_MISSING_NAMES = 4;

/** „Ai toate ingredientele” · „Îți lipsește: ardei gras” · „Îți lipsesc 2: ardei gras, usturoi” (U3). */
export function missingIngredientsText({ missingCount, missing }: Pick<FridgeRecipe, 'missingCount' | 'missing'>): string {
  if (missingCount === 0) return 'Ai toate ingredientele';
  const shown = missing.slice(0, MAX_MISSING_NAMES).map((m) => m.name);
  const rest = missingCount - shown.length;
  const names = shown.join(', ') + (rest > 0 ? ` și încă ${rest}` : '');
  return missingCount === 1 ? `Îți lipsește: ${names}` : `Îți lipsesc ${missingCount}: ${names}`;
}

/** Motivul unei tranzacții de puncte, în istoricul din tabul Progres. */
export const POINT_REASON_LABELS: Record<PointReason, string> = {
  COOKED_RECIPE: 'Ai gătit o rețetă',
  RECIPE_COOKED_BY_OTHER: 'Cineva ți-a gătit rețeta',
  USEFUL_TIP: 'Sfatul tău a fost marcat util',
  LIKE_RECEIVED: 'Apreciere primită',
  CHALLENGE_PARTICIPATION: 'Participare la o provocare',
  CHALLENGE_WIN: 'Ai câștigat o provocare',
  ADMIN_ADJUSTMENT: 'Ajustare făcută de echipă',
};

/** De ce un „Am gătit-o” reușit nu a adus puncte. */
export const NO_POINTS_REASON_LABELS: Record<NoPointsReason, string> = {
  OWN_RECIPE: 'Nu primești puncte pentru propria rețetă',
  ALREADY_REWARDED: 'Ai primit deja puncte pentru rețeta asta',
  DAILY_LIMIT: 'Ai atins limita de rețete punctate în 24 de ore',
};

/** Motivele raportării (U16), în ordinea din dialog: întâi cele mai grave. */
export const REPORT_REASON_LABELS: Record<ReportReason, { label: string; hint: string }> = {
  FOOD_SAFETY: { label: 'Pericol pentru sănătate', hint: 'Ingrediente sau instrucțiuni care pot face rău' },
  ABUSE: { label: 'Limbaj jignitor sau hărțuire', hint: 'Insulte, amenințări, conținut ofensator' },
  SPAM: { label: 'Spam sau reclamă', hint: 'Conținut fără legătură cu rețeta, linkuri promoționale' },
  COPYRIGHT: { label: 'Drepturi de autor', hint: 'Text sau poze copiate fără permisiune' },
  OTHER: { label: 'Altceva', hint: 'Descrie problema mai jos' },
};
export const REPORT_REASONS = Object.keys(REPORT_REASON_LABELS) as ReportReason[];

/** Ce raportezi, în titlul dialogului: „Raportează rețeta”. */
export const REPORT_TARGET_LABELS: Record<ReportTarget, string> = {
  RECIPE: 'rețeta',
  COOK_LOG: 'acest „Am gătit-o”',
  COMMENT: 'comentariul',
  HELP_REQUEST: 'cererea de ajutor',
  HELP_ANSWER: 'răspunsul',
  USER: 'profilul',
};

/** Ce fel de conținut e raportat, în coada de moderare (M2). */
export const REPORT_KIND_LABELS: Record<ReportTarget, string> = {
  RECIPE: 'Rețetă',
  COOK_LOG: '„Am gătit-o”',
  COMMENT: 'Comentariu',
  HELP_REQUEST: 'Cerere de ajutor',
  HELP_ANSWER: 'Răspuns la o cerere de ajutor',
  USER: 'Profil',
};

/** Starea conținutului raportat, când nu mai e vizibil. */
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  VISIBLE: 'Vizibil',
  HIDDEN: 'Deja ascuns',
  DELETED: 'Deja șters',
};

/** Deciziile de moderare (M2, M4), în ordinea din dialog. */
export const MODERATION_ACTION_LABELS: Record<ModerationAction, { label: string; hint: string }> = {
  KEEP: { label: 'Păstrează', hint: 'Nu încalcă regulile. Raportările se închid.' },
  HIDE: { label: 'Ascunde', hint: 'Nu mai apare nicăieri. Dacă a adus puncte, acestea se retrag.' },
  DELETE: { label: 'Șterge', hint: 'Ca la ascundere, dar conținutul e marcat ca șters.' },
  WARN_AUTHOR: { label: 'Avertizează autorul', hint: 'Conținutul rămâne, iar autorul primește un avertisment.' },
  SUSPEND_USER: { label: 'Suspendă autorul', hint: 'Poate citi, dar nu poate publica nimic câteva zile.' },
};

export const ROLE_LABELS: Record<Role, string> = { USER: 'Utilizator', INFLUENCER: 'Influencer', ADMIN: 'Administrator' };

/** Taburile catalogului (A2): numele la singular, cu acordul pentru „adăugată / adăugat”. */
export const CATALOG_LABELS: Record<CatalogKind, { tab: string; noun: string; one: string; feminine: boolean; auditType: string }> = {
  categories: { tab: 'Categorii', noun: 'categorie', one: 'categoria', feminine: true, auditType: 'Category' },
  techniques: { tab: 'Tehnici', noun: 'tehnică', one: 'tehnica', feminine: true, auditType: 'Technique' },
  ingredients: { tab: 'Ingrediente', noun: 'ingredient', one: 'ingredientul', feminine: false, auditType: 'Ingredient' },
};

export const BADGE_TIER_LABELS: Record<BadgeTier, string> = { BRONZE: 'bronz', SILVER: 'argint', GOLD: 'aur' };

const DATE_FORMAT = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** „9 decembrie 2026 la 14:30” (ora locală). */
export function formatDateTime(iso: string): string {
  return DATE_TIME_FORMAT.format(new Date(iso));
}

/** „9 decembrie 2026”. */
export function formatDate(iso: string): string {
  return DATE_FORMAT.format(new Date(iso));
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
