import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize, firstValueFrom, map, Observable, shareReplay, tap } from 'rxjs';
import type { CurrentUser } from '../api/models';

interface SessionResponse {
  accessToken: string;
  user: CurrentUser;
}

export interface RegisterInput {
  email: string;
  username: string;
  displayName: string;
  password: string;
  birthDate: string;
  gdprConsent: true;
}

/**
 * Sesiunea utilizatorului. Access token-ul stă doar în memorie (nu în localStorage);
 * la reîncărcarea paginii îl recuperăm prin /auth/refresh, cu cookie-ul httpOnly.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly base = '/api/v1/auth';

  private readonly _user = signal<CurrentUser | null>(null);
  private token: string | null = null;
  private refreshInFlight$: Observable<string> | null = null;

  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);
  readonly isStaff = computed(() => ['ADMIN', 'INFLUENCER'].includes(this._user()?.role ?? ''));

  accessToken(): string | null {
    return this.token;
  }

  login(identifier: string, password: string) {
    return this.http.post<SessionResponse>(`${this.base}/login`, { identifier, password }).pipe(tap((s) => this.setSession(s)));
  }

  register(input: RegisterInput) {
    return this.http.post<SessionResponse>(`${this.base}/register`, input).pipe(tap((s) => this.setSession(s)));
  }

  /** O singură cerere de refresh odată, chiar dacă mai multe cereri primesc 401 simultan. */
  refresh(): Observable<string> {
    this.refreshInFlight$ ??= this.http.post<SessionResponse>(`${this.base}/refresh`, {}).pipe(
      tap((s) => this.setSession(s)),
      map((s) => s.accessToken),
      finalize(() => (this.refreshInFlight$ = null)),
      shareReplay(1),
    );
    return this.refreshInFlight$;
  }

  /** Rulat la pornirea aplicației (provideAppInitializer). */
  async restoreSession(): Promise<void> {
    try {
      await firstValueFrom(this.refresh());
    } catch {
      this.clear();
    }
  }

  logout() {
    this.http.post(`${this.base}/logout`, {}).subscribe({ error: () => undefined });
    this.clear();
    void this.router.navigateByUrl('/');
  }

  /** Actualizează utilizatorul curent după editarea profilului. */
  setUser(user: CurrentUser) {
    this._user.set(user);
  }

  clear() {
    this.token = null;
    this._user.set(null);
  }

  private setSession(s: SessionResponse) {
    this.token = s.accessToken;
    this._user.set(s.user);
  }
}
