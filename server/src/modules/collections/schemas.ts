import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

export const COLLECTION_NAME_MAX = 60;

export const CollectionBody = z.object({
  name: z
    .string({ error: 'Dă un nume colecției' })
    .trim()
    .min(1, 'Dă un nume colecției')
    .max(COLLECTION_NAME_MAX, `Numele poate avea cel mult ${COLLECTION_NAME_MAX} de caractere`),
});

/** `recipeId`: fiecare colecție spune dacă rețeta e deja în ea (pentru dialogul „Salvează”). */
export const CollectionsQuery = z.object({ recipeId: z.string().min(1).optional() });

export const CollectionRecipesQuery = PaginationQuery;
