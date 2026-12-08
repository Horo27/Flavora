import type { Difficulty, FridgeRecipe, Unit, Visibility } from '../core/api/models';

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

const MAX_MISSING_NAMES = 4;

/** „Ai toate ingredientele” · „Îți lipsește: ardei gras” · „Îți lipsesc 2: ardei gras, usturoi” (U3). */
export function missingIngredientsText({ missingCount, missing }: Pick<FridgeRecipe, 'missingCount' | 'missing'>): string {
  if (missingCount === 0) return 'Ai toate ingredientele';
  const shown = missing.slice(0, MAX_MISSING_NAMES).map((m) => m.name);
  const rest = missingCount - shown.length;
  const names = shown.join(', ') + (rest > 0 ? ` și încă ${rest}` : '');
  return missingCount === 1 ? `Îți lipsește: ${names}` : `Îți lipsesc ${missingCount}: ${names}`;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
