import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { CookLog, CookOutcome, CookResult, Paginated } from './models';

export interface CookInput {
  outcome: CookOutcome;
  note?: string;
  image?: File | null;
}

/** „Am gătit-o” (U9). */
@Injectable({ providedIn: 'root' })
export class CookingApi {
  private readonly http = inject(HttpClient);

  /** Jurnalele reușite ale unei rețete, cele mai noi primele. */
  list(recipeId: string, page = 1, shareToken?: string) {
    let params = new HttpParams().set('page', page);
    if (shareToken) params = params.set('share', shareToken);
    return this.http.get<Paginated<CookLog>>(`/api/v1/recipes/${recipeId}/cooked`, { params });
  }

  cook(recipeId: string, input: CookInput) {
    const body = new FormData();
    body.append('outcome', input.outcome);
    if (input.note) body.append('note', input.note);
    if (input.image) body.append('image', input.image);
    return this.http.post<CookResult>(`/api/v1/recipes/${recipeId}/cooked`, body);
  }

  delete(cookLogId: string) {
    return this.http.delete<void>(`/api/v1/cooked/${cookLogId}`);
  }
}
