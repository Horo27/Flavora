import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, shareReplay } from 'rxjs';
import type { Category, Ingredient, Technique } from './models';

@Injectable({ providedIn: 'root' })
export class TaxonomyApi {
  private readonly http = inject(HttpClient);

  /** Categoriile și tehnicile se schimbă rar, așa că le păstrăm în cache cât timp e deschisă aplicația. */
  readonly categories$ = this.http
    .get<{ items: Category[] }>('/api/v1/categories')
    .pipe(map((r) => r.items), shareReplay(1));

  readonly techniques$ = this.http
    .get<{ items: Technique[] }>('/api/v1/techniques')
    .pipe(map((r) => r.items), shareReplay(1));

  searchIngredients(q: string, limit = 20) {
    const params = new HttpParams().set('q', q).set('limit', limit);
    return this.http.get<{ items: Ingredient[] }>('/api/v1/ingredients', { params }).pipe(map((r) => r.items));
  }

  /** Ingredientele cu aceste id-uri, în ordinea numelui (ex. cele din linkul „Ce am în frigider”). */
  ingredientsByIds(ids: number[]) {
    const params = new HttpParams().set('ids', ids.join(','));
    return this.http.get<{ items: Ingredient[] }>('/api/v1/ingredients', { params }).pipe(map((r) => r.items));
  }
}
