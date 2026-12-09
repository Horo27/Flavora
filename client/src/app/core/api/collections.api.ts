import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { CollectionDetail, CollectionSummary } from './models';

/** Colecțiile personale (U7). Toate cererile sunt ale utilizatorului curent. */
@Injectable({ providedIn: 'root' })
export class CollectionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/collections';

  /** Cu `recipeId`, fiecare colecție are `containsRecipe`. */
  list(recipeId?: string) {
    const params = recipeId ? new HttpParams().set('recipeId', recipeId) : undefined;
    return this.http.get<{ items: CollectionSummary[] }>(this.base, { params });
  }

  get(id: string, page = 1) {
    return this.http.get<CollectionDetail>(`${this.base}/${id}`, { params: new HttpParams().set('page', page) });
  }

  create(name: string) {
    return this.http.post<{ collection: CollectionSummary }>(this.base, { name });
  }

  rename(id: string, name: string) {
    return this.http.patch<{ collection: CollectionSummary }>(`${this.base}/${id}`, { name });
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  addRecipe(id: string, recipeId: string) {
    return this.http.put<void>(`${this.base}/${id}/items/${recipeId}`, {});
  }

  removeRecipe(id: string, recipeId: string) {
    return this.http.delete<void>(`${this.base}/${id}/items/${recipeId}`);
  }
}
