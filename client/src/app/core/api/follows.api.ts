import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { FeedPage, FollowResult } from './models';

/** Urmărirea altor utilizatori și fluxul personalizat (U8). */
@Injectable({ providedIn: 'root' })
export class FollowsApi {
  private readonly http = inject(HttpClient);

  follow(userId: string) {
    return this.http.put<FollowResult>(`/api/v1/users/${userId}/follow`, {});
  }

  unfollow(userId: string) {
    return this.http.delete<FollowResult>(`/api/v1/users/${userId}/follow`);
  }

  /** Cele mai noi primele; pagina următoare se cere cu `nextCursor` din cea anterioară. */
  feed(cursor?: string | null, limit = 6) {
    let params = new HttpParams().set('limit', limit);
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<FeedPage>('/api/v1/feed', { params });
  }
}
