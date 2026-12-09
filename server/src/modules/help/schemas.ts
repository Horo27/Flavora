import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

/** Câmpurile text din formularul multipart „Cere ajutor”; poza (opțională) vine în req.file. */
export const HelpRequestBody = z.object({
  description: z
    .string({ error: 'Descrie problema' })
    .trim()
    .min(10, 'Descrie problema în cel puțin 10 caractere')
    .max(2000, 'Descrierea poate avea cel mult 2000 de caractere'),
});

export const HelpAnswerBody = z.object({
  text: z
    .string({ error: 'Scrie un răspuns' })
    .trim()
    .min(3, 'Răspunsul trebuie să aibă cel puțin 3 caractere')
    .max(2000, 'Răspunsul poate avea cel mult 2000 de caractere'),
});

export const HelpListQuery = PaginationQuery.extend({ share: z.string().optional() });
