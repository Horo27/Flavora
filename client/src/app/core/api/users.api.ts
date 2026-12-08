import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { CurrentUser, UserProfile } from './models';

@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/users';

  profile(username: string) {
    return this.http.get<{ user: UserProfile }>(`${this.base}/${encodeURIComponent(username)}`);
  }

  updateMe(input: { username?: string; displayName?: string; bio?: string | null }) {
    return this.http.patch<{ user: CurrentUser }>(`${this.base}/me`, input);
  }

  uploadAvatar(file: File) {
    const body = new FormData();
    body.append('image', file);
    return this.http.post<{ user: CurrentUser }>(`${this.base}/me/avatar`, body);
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.http.post<void>(`${this.base}/me/password`, { currentPassword, newPassword });
  }

  deleteMe(password: string) {
    return this.http.delete<void>(`${this.base}/me`, { body: { password } });
  }
}
