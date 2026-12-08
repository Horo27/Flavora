import type { Difficulty, Unit, Visibility } from '../core/api/models';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { EASY: 'Ușor', MEDIUM: 'Mediu', HARD: 'Greu' };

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

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
