import { z } from 'zod';

export const REPORT_DETAILS_MAX = 1000;

export const REPORT_TARGETS = ['RECIPE', 'COOK_LOG', 'COMMENT', 'HELP_REQUEST', 'HELP_ANSWER', 'USER'] as const;
export const REPORT_REASONS = ['FOOD_SAFETY', 'COPYRIGHT', 'ABUSE', 'SPAM', 'OTHER'] as const;

export const ReportBody = z
  .object({
    targetType: z.enum(REPORT_TARGETS, { error: 'Tip de conținut invalid' }),
    targetId: z.string({ error: 'Lipsește conținutul raportat' }).trim().min(1, 'Lipsește conținutul raportat'),
    reason: z.enum(REPORT_REASONS, { error: 'Alege motivul raportării' }),
    details: z
      .string()
      .trim()
      .max(REPORT_DETAILS_MAX, `Detaliile pot avea cel mult ${REPORT_DETAILS_MAX} de caractere`)
      .optional()
      .transform((v) => v || undefined),
    /** token-ul din linkul unei rețete „doar cu link”, ca raportorul să o poată vedea */
    share: z.string().optional(),
  })
  .refine((r) => r.reason !== 'OTHER' || !!r.details, { path: ['details'], message: 'Descrie problema' });
export type ReportInput = z.infer<typeof ReportBody>;
