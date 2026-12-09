import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { shareReplay } from 'rxjs';
import type { GamificationRules, Progress } from './models';

/** Regulile de punctare și progresul utilizatorului curent (U12, Q3). */
@Injectable({ providedIn: 'root' })
export class GamificationApi {
  private readonly http = inject(HttpClient);

  /** Regulile se schimbă doar la o nouă versiune a serverului, deci le cerem o singură dată. */
  private readonly rules$ = this.http.get<GamificationRules>('/api/v1/gamification/rules').pipe(shareReplay(1));

  rules() {
    return this.rules$;
  }

  myProgress() {
    return this.http.get<{ progress: Progress }>('/api/v1/users/me/progress');
  }
}
