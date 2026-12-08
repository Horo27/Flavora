import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export const VISIBILITIES = ['PUBLIC', 'PRIVATE', 'UNLISTED'] as const;
export const UNITS = ['G', 'KG', 'ML', 'L', 'CUP', 'TBSP', 'TSP', 'GLASS', 'PIECE', 'PINCH', 'TO_TASTE'] as const;
const UNITS_WITHOUT_QUANTITY: readonly string[] = ['TO_TASTE', 'PINCH'];

const RecipeIngredientInput = z
  .object({
    ingredientId: z.number().int().positive(),
    quantity: z.number().positive().max(100_000).nullable().optional(),
    unit: z.enum(UNITS),
    note: z.string().trim().max(100).optional(),
  })
  .refine((i) => UNITS_WITHOUT_QUANTITY.includes(i.unit) || i.quantity != null, {
    message: 'Cantitatea este obligatorie pentru această unitate de măsură',
    path: ['quantity'],
  });

const fields = {
  title: z.string().trim().min(3, 'Titlul trebuie să aibă minimum 3 caractere').max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  categoryId: z.number().int().positive(),
  servings: z.number().int().min(1).max(50),
  prepMinutes: z.number().int().min(1).max(24 * 60),
  difficulty: z.enum(DIFFICULTIES),
  visibility: z.enum(VISIBILITIES),
  ingredients: z.array(RecipeIngredientInput).min(1, 'Adaugă cel puțin un ingredient').max(60),
  steps: z.array(z.string().trim().min(3, 'Pasul este prea scurt').max(2000)).min(1, 'Adaugă cel puțin un pas').max(50),
  techniqueIds: z.array(z.number().int().positive()).max(10),
};

const noDuplicateIngredients = (r: { ingredients?: { ingredientId: number }[] }) =>
  !r.ingredients || new Set(r.ingredients.map((i) => i.ingredientId)).size === r.ingredients.length;

export const CreateRecipeBody = z
  .object({ ...fields, visibility: fields.visibility.default('PUBLIC'), techniqueIds: fields.techniqueIds.default([]) })
  .refine(noDuplicateIngredients, { message: 'Un ingredient apare de două ori', path: ['ingredients'] });

export const UpdateRecipeBody = z
  .object(fields)
  .partial()
  .refine(noDuplicateIngredients, { message: 'Un ingredient apare de două ori', path: ['ingredients'] });

export type CreateRecipeInput = z.infer<typeof CreateRecipeBody>;
export type UpdateRecipeInput = z.infer<typeof UpdateRecipeBody>;

// Căutarea avansată (după ingrediente) se adaugă în Sprint 2 (U3).
export const ListRecipesQuery = PaginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  techniqueId: z.coerce.number().int().positive().optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  maxMinutes: z.coerce.number().int().positive().optional(),
  author: z.string().trim().optional(), // username
  mine: z.stringbool().optional(), // rețetele mele, inclusiv private/nelistate
  sort: z.enum(['new', 'popular', 'cooked']).default('new'),
});

export const GetRecipeQuery = z.object({ share: z.string().optional() });
