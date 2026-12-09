import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { HelpAnswer, HelpRequest, MarkUsefulResult, Paginated } from './models';

/** Cereri de ajutor (U10) și „sfat util” (U11). */
@Injectable({ providedIn: 'root' })
export class HelpApi {
  private readonly http = inject(HttpClient);

  /** Cererile unei rețete, cele mai noi primele, cu răspunsurile lor. */
  list(recipeId: string, page = 1, shareToken?: string) {
    let params = new HttpParams().set('page', page);
    if (shareToken) params = params.set('share', shareToken);
    return this.http.get<Paginated<HelpRequest>>(`/api/v1/recipes/${recipeId}/help`, { params });
  }

  /** Cerere directă, fără un „Am gătit-o” eșuat. */
  ask(recipeId: string, description: string, image?: File | null) {
    const body = new FormData();
    body.append('description', description);
    if (image) body.append('image', image);
    return this.http.post<{ helpRequest: HelpRequest }>(`/api/v1/recipes/${recipeId}/help`, body);
  }

  answer(helpRequestId: string, text: string) {
    return this.http.post<{ answer: HelpAnswer }>(`/api/v1/help/${helpRequestId}/answers`, { text });
  }

  /** Doar autorul rețetei. */
  markUseful(answerId: string) {
    return this.http.post<MarkUsefulResult>(`/api/v1/answers/${answerId}/useful`, {});
  }
}
