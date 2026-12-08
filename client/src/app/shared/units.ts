import type { Unit } from '../core/api/models';
import { needsDe, UNIT_LABELS } from './labels';

/**
 * Porții și unități de măsură (U4, CS5): scalarea cantităților și afișarea în ambele sisteme,
 * unitățile uzuale (cană, lingură) și cele metrice (g, ml). Funcții pure, testate în units.spec.ts.
 */

/** ml într-o unitate de volum (cana și paharul uzuale în România). */
export const ML_PER_UNIT: Partial<Record<Unit, number>> = { ML: 1, L: 1000, CUP: 240, GLASS: 200, TBSP: 15, TSP: 5 };
/** g într-o unitate de masă. */
export const G_PER_UNIT: Partial<Record<Unit, number>> = { G: 1, KG: 1000 };

/** Singular și plural. UNIT_LABELS rămâne la singular, pentru că îl folosește și formularul de rețetă. */
const KITCHEN_UNITS: Partial<Record<Unit, [one: string, many: string]>> = {
  CUP: ['cană', 'căni'],
  GLASS: ['pahar', 'pahare'],
  TBSP: ['lingură', 'linguri'],
  TSP: ['linguriță', 'lingurițe'],
};

const FRACTIONS: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

/** Peste ~4 căni, echivalentul în căni nu mai ajută (3 l de apă nu se măsoară cu cana). */
const MAX_KITCHEN_ML = 1000;

export type Density = { gramsPerMl: number | null; gramsPerPiece: number | null };

export function scaleQuantity(quantity: number | null, fromServings: number, toServings: number): number | null {
  if (quantity == null) return null;
  return (quantity * toServings) / fromServings;
}

/** Rotunjește la pasul dat (¼ sau ½): 1.5 → „1½”. O cantitate pozitivă nu devine niciodată 0. */
function fraction(value: number, step: 0.25 | 0.5): { text: string; value: number } {
  const rounded = Math.max(step, Math.round(value / step) * step);
  const whole = Math.floor(rounded);
  const rest = FRACTIONS[rounded - whole] ?? '';
  return { text: whole ? `${whole}${rest}` : rest, value: rounded };
}

/** Virgulă zecimală, fără zerouri la final: 1.50 → „1,5”. */
function decimal(value: number, digits: number): string {
  return String(Number(value.toFixed(digits))).replace('.', ',');
}

/** „1 cană”, „1½ căni”, „¾ linguriță”, „20 de linguri”. */
function kitchen(value: number, unit: Unit): string {
  const [one, many] = KITCHEN_UNITS[unit]!;
  const f = fraction(value, 0.25);
  return f.value <= 1 ? `${f.text} ${one}` : `${f.text} ${needsDe(f.value) ? 'de ' : ''}${many}`;
}

/** g și ml: sub 10 cu o zecimală, sub 100 întregi, apoi rotunjite la 5; de la 1000, în kg / l. */
function metric(value: number, base: 'g' | 'ml'): string {
  const rounded = value < 10 ? Math.max(0.1, Number(value.toFixed(1))) : value < 100 ? Math.round(value) : Math.round(value / 5) * 5;
  if (rounded >= 1000) return `${decimal(value / 1000, 2)} ${base === 'g' ? 'kg' : 'l'}`;
  return `${decimal(rounded, 1)} ${base}`;
}

/** ml → unitatea uzuală potrivită: căni de la 60 ml, linguri de la 15 ml, altfel lingurițe. */
function inKitchenUnits(ml: number): string | null {
  if (ml > MAX_KITCHEN_ML) return null;
  const unit: Unit = ml >= 60 ? 'CUP' : ml >= 15 ? 'TBSP' : 'TSP';
  return `≈ ${kitchen(ml / ML_PER_UNIT[unit]!, unit)}`;
}

/** Textul principal al cantității: „½ buc.”, „2 linguri”, „335 g”, „după gust”. */
export function formatAmount(quantity: number | null, unit: Unit): string {
  if (quantity == null || unit === 'TO_TASTE' || unit === 'PINCH') return UNIT_LABELS[unit];
  if (unit === 'PIECE') return `${fraction(quantity, 0.5).text} ${UNIT_LABELS.PIECE}`;
  if (KITCHEN_UNITS[unit]) return kitchen(quantity, unit);
  const grams = G_PER_UNIT[unit];
  if (grams) return metric(quantity * grams, 'g');
  return metric(quantity * ML_PER_UNIT[unit]!, 'ml');
}

/**
 * Echivalentul în celălalt sistem (CS5), afișat estompat după cantitate:
 * „240 ml ≈ 125 g” pentru o cană de făină, „≈ 2 căni” pentru 250 g de făină, „≈ 330 g” pentru 6 ouă.
 * `null` când nu are sens (fără densitate, „după gust”, cantități prea mari pentru cană).
 */
export function equivalent(quantity: number | null, unit: Unit, ingredient: Density): string | null {
  if (quantity == null || quantity <= 0) return null;
  const { gramsPerMl, gramsPerPiece } = ingredient;
  if (KITCHEN_UNITS[unit]) {
    const ml = quantity * ML_PER_UNIT[unit]!;
    return gramsPerMl ? `${metric(ml, 'ml')} ≈ ${metric(ml * gramsPerMl, 'g')}` : metric(ml, 'ml');
  }
  const grams = G_PER_UNIT[unit];
  if (grams) return gramsPerMl ? inKitchenUnits((quantity * grams) / gramsPerMl) : null;
  if (unit === 'ML' || unit === 'L') return inKitchenUnits(quantity * ML_PER_UNIT[unit]!);
  if (unit === 'PIECE' && gramsPerPiece) return `≈ ${metric(quantity * gramsPerPiece, 'g')}`;
  return null;
}
