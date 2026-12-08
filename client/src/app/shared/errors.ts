import { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorBody } from '../core/api/models';

/** Extrage un mesaj lizibil dintr-o eroare HTTP a API-ului Flavora. */
export function apiErrorMessage(err: unknown, fallback = 'A apărut o eroare. Încearcă din nou.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Serverul nu răspunde. Verifică conexiunea.';
    const body = err.error as ApiErrorBody | null;
    const details = body?.error?.details;
    if (details && typeof details === 'object') {
      const first = Object.values(details as Record<string, unknown>).flat().find((v) => typeof v === 'string');
      if (first) return first as string;
    }
    if (body?.error?.message) return body.error.message;
  }
  return fallback;
}
