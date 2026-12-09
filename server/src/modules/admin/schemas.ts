import { z } from 'zod';
import { slugify } from '../../lib/slug.js';
import { PaginationQuery } from '../../lib/pagination.js';
import { JUSTIFICATION_MAX, JUSTIFICATION_MIN, SUSPEND_DAYS } from '../moderation/schemas.js';

export const SearchQuery = PaginationQuery.extend({
  q: z.string().trim().max(60).optional(),
});

/** Id-urile din catalog sunt numere; un id greșit dă 404, nu 500. */
export const CatalogId = z.coerce.number().int().positive();

/** Rolul ADMIN nu se acordă și nu se retrage din interfață. */
export const RoleBody = z.object({
  role: z.enum(['USER', 'INFLUENCER'], { error: 'Rolul poate fi doar Utilizator sau Influencer' }),
});

/** Aceleași limite ca la suspendarea din coada de moderare (M4). */
export const SuspensionBody = z.object({
  days: z
    .number({ error: 'Alege numărul de zile' })
    .int('Alege un număr întreg de zile')
    .min(SUSPEND_DAYS.min, `Suspendarea durează între ${SUSPEND_DAYS.min} și ${SUSPEND_DAYS.max} de zile`)
    .max(SUSPEND_DAYS.max, `Suspendarea durează între ${SUSPEND_DAYS.min} și ${SUSPEND_DAYS.max} de zile`),
  reason: z
    .string({ error: 'Scrie motivul' })
    .trim()
    .min(JUSTIFICATION_MIN, `Motivul trebuie să aibă cel puțin ${JUSTIFICATION_MIN} caractere`)
    .max(JUSTIFICATION_MAX, `Motivul poate avea cel mult ${JUSTIFICATION_MAX} de caractere`),
});

export const CATALOG_NAME_MAX = 60;

const Name = z
  .string({ error: 'Scrie numele' })
  .trim()
  .min(2, 'Numele trebuie să aibă cel puțin 2 caractere')
  .max(CATALOG_NAME_MAX, `Numele poate avea cel mult ${CATALOG_NAME_MAX} de caractere`)
  .refine((name) => slugify(name).length > 0, 'Numele trebuie să conțină litere sau cifre');

export const CategoryBody = z.object({ name: Name });

export const TechniqueBody = z.object({
  name: Name,
  description: z
    .string()
    .trim()
    .max(500, 'Descrierea poate avea cel mult 500 de caractere')
    .nullish()
    .transform((d) => d || null),
});
export const TechniquePatch = TechniqueBody.partial();

const positive = (max: number, what: string) =>
  z
    .number({ error: `${what} trebuie să fie un număr` })
    .positive(`${what} trebuie să fie mai mare decât 0`)
    .max(max, `${what} poate fi cel mult ${max}`)
    .nullable();

export const IngredientBody = z.object({
  name: Name,
  isStaple: z.boolean().default(false),
  gramsPerMl: positive(10, 'Densitatea (g/ml)').default(null),
  gramsPerPiece: positive(5000, 'Greutatea unei bucăți').default(null),
});
export const IngredientPatch = z.object({
  name: Name,
  isStaple: z.boolean(),
  gramsPerMl: positive(10, 'Densitatea (g/ml)'),
  gramsPerPiece: positive(5000, 'Greutatea unei bucăți'),
}).partial();
