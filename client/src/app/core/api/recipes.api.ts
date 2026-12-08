import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Difficulty, FridgeRecipe, Paginated, RecipeDetail, RecipeInput, RecipeSort, RecipeSummary } from './models';

export interface RecipeQuery {
  q?: string;
  categoryId?: number;
  techniqueId?: number;
  difficulty?: Difficulty;
  maxMinutes?: number;
  author?: string;
  mine?: boolean;
  sort?: RecipeSort;
  page?: number;
  pageSize?: number;
}

export interface FridgeQuery {
  ids: number[];
  categoryId?: number;
  difficulty?: Difficulty;
  maxMinutes?: number;
  page?: number;
  pageSize?: number;
}

/** Parametrii goi (undefined, null, '') nu se trimit. */
function toParams(query: object) {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class RecipesApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/recipes';

  list(query: RecipeQuery = {}) {
    return this.http.get<Paginated<RecipeSummary>>(this.base, { params: toParams(query) });
  }

  /** „Ce am în frigider” (U3): rețetele ordonate după câte ingrediente lipsesc. */
  byIngredients({ ids, ...filters }: FridgeQuery) {
    const params = toParams({ ...filters, ids: ids.join(',') });
    return this.http.get<Paginated<FridgeRecipe>>(`${this.base}/by-ingredients`, { params });
  }

  get(id: string, shareToken?: string) {
    const params = shareToken ? new HttpParams().set('share', shareToken) : undefined;
    return this.http.get<{ recipe: RecipeDetail }>(`${this.base}/${id}`, { params });
  }

  create(input: RecipeInput) {
    return this.http.post<{ recipe: RecipeDetail }>(this.base, input);
  }

  update(id: string, input: Partial<RecipeInput>) {
    return this.http.patch<{ recipe: RecipeDetail }>(`${this.base}/${id}`, input);
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  uploadImage(id: string, file: File) {
    const body = new FormData();
    body.append('image', file);
    return this.http.post<{ image: { id: string; url: string; position: number } }>(`${this.base}/${id}/images`, body);
  }

  deleteImage(id: string, imageId: string) {
    return this.http.delete<void>(`${this.base}/${id}/images/${imageId}`);
  }
}
