import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { NotificationsPage } from './models';

/** Notificările utilizatorului curent (U15). */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);

  /** Cele mai noi primele; `unread` = doar necititele. */
  list(page = 1, pageSize = 20, unread = false) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (unread) params = params.set('unread', 'true');
    return this.http.get<NotificationsPage>('/api/v1/notifications', { params });
  }

  unreadCount() {
    return this.http.get<{ unreadCount: number }>('/api/v1/notifications/unread-count');
  }

  /** Fără `ids`: toate. */
  markRead(ids?: string[]) {
    return this.http.post<{ unreadCount: number }>('/api/v1/notifications/read', ids ? { ids } : {});
  }
}
