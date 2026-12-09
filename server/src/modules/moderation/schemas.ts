import { z } from 'zod';
import { PaginationQuery } from '../../lib/pagination.js';

export const JUSTIFICATION_MIN = 10;
export const JUSTIFICATION_MAX = 1000;
export const SUSPEND_DAYS = { min: 1, max: 30 } as const;

export const QueueQuery = PaginationQuery.extend({
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).default('OPEN'),
});

export const MODERATION_ACTIONS = ['KEEP', 'HIDE', 'DELETE', 'WARN_AUTHOR', 'SUSPEND_USER'] as const;
/** Un cont nu are status, deci nu poate fi ascuns sau șters din coada de moderare. */
export const USER_TARGET_ACTIONS: readonly (typeof MODERATION_ACTIONS)[number][] = ['KEEP', 'WARN_AUTHOR', 'SUSPEND_USER'];

export const DecisionBody = z
  .object({
    action: z.enum(MODERATION_ACTIONS, { error: 'Alege decizia' }),
    justification: z
      .string({ error: 'Scrie justificarea' })
      .trim()
      .min(JUSTIFICATION_MIN, `Justificarea trebuie să aibă cel puțin ${JUSTIFICATION_MIN} caractere`)
      .max(JUSTIFICATION_MAX, `Justificarea poate avea cel mult ${JUSTIFICATION_MAX} de caractere`),
    suspendDays: z
      .number({ error: 'Alege numărul de zile' })
      .int('Alege un număr întreg de zile')
      .min(SUSPEND_DAYS.min, `Suspendarea durează între ${SUSPEND_DAYS.min} și ${SUSPEND_DAYS.max} de zile`)
      .max(SUSPEND_DAYS.max, `Suspendarea durează între ${SUSPEND_DAYS.min} și ${SUSPEND_DAYS.max} de zile`)
      .optional(),
  })
  .refine((d) => d.action !== 'SUSPEND_USER' || d.suspendDays !== undefined, {
    path: ['suspendDays'],
    message: `Alege pentru câte zile (${SUSPEND_DAYS.min}–${SUSPEND_DAYS.max})`,
  });
export type DecisionInput = z.infer<typeof DecisionBody>;
