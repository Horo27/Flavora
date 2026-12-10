import { DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { NotificationsApi } from '../api/notifications.api';
import type { AppNotification } from '../api/models';
import { AuthService } from '../auth/auth.service';

/** Cât de des întreabă clientul de notificări noi (fără WebSocket, vezi PROGRESS.md, secțiunea 5). */
export const POLL_INTERVAL_MS = 60_000;

/**
 * Numărul de notificări necitite, pentru clopoțel (U15). Cât timp ești logat, îl reia la fiecare
 * minut, dar doar cu tabul vizibil, și imediat când revii în tab. Marcarea ca citit trece tot pe aici,
 * ca numărul să fie corect peste tot.
 */
@Injectable({ providedIn: 'root' })
export class NotificationCenter {
  private readonly api = inject(NotificationsApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly _unread = signal(0);
  readonly unread = this._unread.asReadonly();

  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly onVisible = () => {
    if (document.visibilityState === 'visible') this.refresh();
  };

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) this.start();
      else this.stop();
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  refresh() {
    if (!this.auth.isLoggedIn()) return;
    this.api.unreadCount().subscribe({ next: (r) => this._unread.set(r.unreadCount), error: () => undefined });
  }

  /** Numărul venit odată cu o listă de notificări (pagina /notificari). */
  sync(unreadCount: number) {
    this._unread.set(unreadCount);
  }

  /** Marchează notificarea ca citită (dacă nu era) și deschide linkul ei. */
  open(n: AppNotification) {
    if (!n.read) this.markRead([n.id]).subscribe({ error: () => undefined });
    if (n.link) void this.router.navigateByUrl(n.link);
  }

  /** Fără `ids`: toate. Cererea pleacă la abonare; numărul din clopoțel se actualizează după răspuns. */
  markRead(ids?: string[]) {
    return this.api.markRead(ids).pipe(tap((r) => this._unread.set(r.unreadCount)));
  }

  private start() {
    if (this.timer) return;
    this.refresh();
    this.timer = setInterval(() => {
      if (document.visibilityState === 'visible') this.refresh();
    }, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  private stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    document.removeEventListener('visibilitychange', this.onVisible);
    this._unread.set(0);
  }
}
