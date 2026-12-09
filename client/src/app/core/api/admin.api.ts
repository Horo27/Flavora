import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import type { AdminUser, AuditEntry, CatalogInput, CatalogItem, CatalogKind, Paginated } from './models';

/** Panoul administratorului (A1, A2, Q8). Doar pentru rolul ADMIN. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/admin';

  users(q: string, page = 1) {
    let params = new HttpParams().set('page', page);
    if (q) params = params.set('q', q);
    return this.http.get<Paginated<AdminUser>>(`${this.base}/users`, { params });
  }

  setRole(userId: string, role: 'USER' | 'INFLUENCER') {
    return this.http.patch<{ user: AdminUser }>(`${this.base}/users/${userId}/role`, { role }).pipe(map((r) => r.user));
  }

  suspend(userId: string, days: number, reason: string) {
    return this.http.post<{ user: AdminUser }>(`${this.base}/users/${userId}/suspension`, { days, reason }).pipe(map((r) => r.user));
  }

  liftSuspension(userId: string) {
    return this.http.delete<{ user: AdminUser }>(`${this.base}/users/${userId}/suspension`).pipe(map((r) => r.user));
  }

  audit(page = 1) {
    return this.http.get<Paginated<AuditEntry>>(`${this.base}/audit`, { params: new HttpParams().set('page', page) });
  }

  /** Categoriile și tehnicile vin toate odată; ingredientele, paginat și cu căutare. Aici au aceeași formă. */
  catalog(kind: CatalogKind, q = '', page = 1): Observable<Paginated<CatalogItem>> {
    if (kind !== 'ingredients') {
      return this.http
        .get<{ items: CatalogItem[] }>(`${this.base}/${kind}`)
        .pipe(map(({ items }) => ({ items, page: 1, pageSize: items.length, total: items.length })));
    }
    let params = new HttpParams().set('page', page);
    if (q) params = params.set('q', q);
    return this.http.get<Paginated<CatalogItem>>(`${this.base}/${kind}`, { params });
  }

  createItem(kind: CatalogKind, input: CatalogInput) {
    return this.http.post<{ item: CatalogItem }>(`${this.base}/${kind}`, input).pipe(map((r) => r.item));
  }

  updateItem(kind: CatalogKind, id: number, input: CatalogInput) {
    return this.http.patch<{ item: CatalogItem }>(`${this.base}/${kind}/${id}`, input).pipe(map((r) => r.item));
  }

  deleteItem(kind: CatalogKind, id: number) {
    return this.http.delete<void>(`${this.base}/${kind}/${id}`);
  }
}
