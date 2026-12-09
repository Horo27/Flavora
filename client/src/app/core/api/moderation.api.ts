import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { DecisionInput, DecisionResult, Paginated, QueueGroup } from './models';

/** Coada de moderare (M1, M2, M4). Doar pentru Influenceri și administratori. */
@Injectable({ providedIn: 'root' })
export class ModerationApi {
  private readonly http = inject(HttpClient);

  /** Raportările deschise, grupate pe țintă, de la cele mai urgente. */
  queue(page = 1) {
    return this.http.get<Paginated<QueueGroup>>('/api/v1/moderation/reports', { params: new HttpParams().set('page', page) });
  }

  decide(reportId: string, input: DecisionInput) {
    return this.http.post<DecisionResult>(`/api/v1/moderation/reports/${reportId}/decision`, input);
  }
}
