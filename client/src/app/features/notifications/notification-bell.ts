import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { map, of } from 'rxjs';
import type { AppNotification } from '../../core/api/models';
import { NotificationsApi } from '../../core/api/notifications.api';
import { NotificationCenter } from '../../core/notifications/notification-center';
import { NOTIFICATION_ICONS, timeAgo, unreadBadge } from '../../shared/notifications';

/** Câte notificări arată meniul; restul sunt pe pagina /notificari. */
const MENU_SIZE = 5;

/**
 * Clopoțelul din bara de sus (U15), pe desktop și pe telefon: numărul de necitite și un meniu
 * cu ultimele notificări. Lista se încarcă la fiecare deschidere a meniului.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink, MatBadgeModule, MatButtonModule, MatIconModule, MatMenuModule, MatProgressSpinnerModule],
  template: `
    <button
      mat-icon-button
      [matMenuTriggerFor]="menu"
      (menuOpened)="opened.set(opened() + 1)"
      [attr.aria-label]="label()"
    >
      <mat-icon [matBadge]="badge()" [matBadgeHidden]="!badge()" matBadgeSize="small" aria-hidden="false">notifications</mat-icon>
    </button>
    <mat-menu #menu="matMenu" xPosition="before" class="notification-menu">
      <ng-template matMenuContent>
        <div class="head" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
          <span>Notificări</span>
          @if (center.unread()) {
            <button mat-button (click)="markAll()">Marchează toate ca citite</button>
          }
        </div>
        @if (latest.error()) {
          <p class="note">Nu am putut încărca notificările.</p>
        } @else if (!latest.hasValue() || latest.isLoading()) {
          <div class="note"><mat-spinner diameter="24" /></div>
        } @else {
          @for (n of latest.value(); track n.id) {
            <button mat-menu-item class="item" [class.unread]="!n.read" (click)="center.open(n)">
              <mat-icon>{{ icons[n.type] }}</mat-icon>
              <span class="body">
                <span class="message">{{ n.message }}</span>
                <span class="time">{{ ago(n.createdAt) }}</span>
              </span>
            </button>
          } @empty {
            <p class="note">Nicio notificare încă.</p>
          }
        }
        <a mat-menu-item routerLink="/notificari" class="all"><mat-icon>list</mat-icon> Vezi toate notificările</a>
      </ng-template>
    </mat-menu>
  `,
  styles: `
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 8px 4px 16px; font: var(--mat-sys-title-small); }
    .note { margin: 0; padding: 12px 16px; color: var(--mat-sys-on-surface-variant); display: flex; justify-content: center; }
    .item { height: auto; min-height: 56px; padding-top: 8px; padding-bottom: 8px; white-space: normal; line-height: 1.35; }
    .item .body { display: flex; flex-direction: column; gap: 2px; }
    .item .message { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .item .time { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .item.unread { background: var(--mat-sys-secondary-container); }
    .item.unread .message { font-weight: 600; }
    .all { color: var(--mat-sys-primary); }
  `,
})
export class NotificationBell {
  private readonly api = inject(NotificationsApi);
  protected readonly center = inject(NotificationCenter);

  protected readonly icons = NOTIFICATION_ICONS;
  protected readonly ago = (iso: string) => timeAgo(iso);
  protected readonly badge = computed(() => unreadBadge(this.center.unread()));
  protected readonly label = computed(() => {
    const n = this.center.unread();
    return n ? `Notificări, ${n === 1 ? 'una necitită' : `${n} necitite`}` : 'Notificări';
  });

  /** crește la fiecare deschidere a meniului, ca lista să se reîncarce */
  protected readonly opened = signal(0);
  protected readonly latest = rxResource<AppNotification[], number>({
    params: () => this.opened(),
    stream: ({ params }) => (params ? this.api.list(1, MENU_SIZE).pipe(map((page) => page.items)) : of([])),
  });

  protected markAll() {
    this.center.markRead().subscribe({
      next: () => this.latest.update((items) => items?.map((n) => ({ ...n, read: true }))),
      error: () => undefined,
    });
  }
}
