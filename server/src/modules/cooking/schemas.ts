import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

export const NOTE_MAX = 1000;

/** Câmpurile text din formularul multipart „Am gătit-o”; poza vine separat, în req.file. */
export const CookedBody = z.object({
  outcome: z.enum(['SUCCESS', 'FAILED'], { error: 'Alege dacă ți-a ieșit sau nu' }),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX, `Nota poate avea cel mult ${NOTE_MAX} de caractere`)
    .optional()
    .transform((v) => v || undefined),
});
export type CookedInput = z.infer<typeof CookedBody>;

export const CookLogsQuery = PaginationQuery.extend({ share: z.string().optional() });
