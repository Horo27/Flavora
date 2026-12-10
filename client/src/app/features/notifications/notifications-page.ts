import { Component, effect, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import type { AppNotification, NotificationsPage as Page } from '../../core/api/models';
import { NotificationsApi } from '../../core/api/notifications.api';
import { NotificationCenter } from '../../core/notifications/notification-center';
import { formatDateTime } from '../../shared/labels';
import { NOTIFICATION_ICONS, timeAgo } from '../../shared/notifications';

const PAGE_SIZE = 20;

/** Toate notificările (U15), cele mai noi primele, cu filtrul „Necitite” și „Marchează toate ca citite”. */
@Component({
  selector: 'app-notifications-page',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <h1>Notificări</h1>
    <div class="toolbar">
      <mat-button-toggle-group [value]="filter()" (change)="filter.set($event.value)" aria-label="Ce notificări arăt">
        <mat-button-toggle value="all">Toate</mat-button-toggle>
        <mat-button-toggle value="unread">Necitite ({{ center.unread() }})</mat-button-toggle>
      </mat-button-toggle-group>
      @if (center.unread()) {
        <button mat-stroked-button (click)="markAll()" [disabled]="busy()"><mat-icon>done_all</mat-icon> Marchează toate ca citite</button>
      }
    </div>

    @if (notifications.error()) {
      <p class="error-text">Nu am putut încărca notificările. Încearcă din nou.</p>
    } @else if (!notifications.hasValue() && notifications.isLoading()) {
      <mat-spinner diameter="32" />
    } @else {
      <ul class="list">
        @for (n of items(); track n.id) {
          <li>
            <button type="button" class="item" [class.unread]="!n.read" [class.static]="!n.link" (click)="open(n)">
              <mat-icon class="icon">{{ icons[n.type] }}</mat-icon>
              <span class="body">
                <span class="message">{{ n.message }}</span>
                <time class="time" [attr.datetime]="n.createdAt" [title]="exact(n.createdAt)">{{ ago(n.createdAt) }}</time>
              </span>
              @if (!n.read) {
                <span class="dot" aria-label="necitită"></span>
              }
            </button>
          </li>
        } @empty {
          <p class="empty-state">{{ filter() === 'unread' ? 'Nu ai notificări necitite.' : 'Nicio notificare încă. Aici afli când cineva îți comentează rețetele, îți răspunde sau îți marchează un sfat util.' }}</p>
        }
      </ul>
      @if (notifications.hasValue() && items().length < notifications.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="notifications.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
    .toolbar button { min-height: 44px; }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .item {
      display: flex; align-items: flex-start; gap: 12px; width: 100%; min-height: 56px; padding: 12px 16px;
      border: 0; border-radius: 16px; text-align: left; font: inherit; color: inherit; cursor: pointer;
      background: var(--mat-sys-surface-container-low);
    }
    .item.static { cursor: default; }
    .item.unread { background: var(--mat-sys-secondary-container); }
    .item.unread .message { font-weight: 600; }
    .icon { flex: none; color: var(--mat-sys-primary); }
    .body { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .message { overflow-wrap: anywhere; }
    .time { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .dot { flex: none; width: 10px; height: 10px; margin-top: 6px; border-radius: 50%; background: var(--mat-sys-primary); }
    .more { display: block; margin: 16px auto 0; min-height: 44px; }
  `,
})
export class NotificationsPage {
  private readonly api = inject(NotificationsApi);
  protected readonly center = inject(NotificationCenter);

  protected readonly icons = NOTIFICATION_ICONS;
  protected readonly ago = (iso: string) => timeAgo(iso);
  protected readonly exact = formatDateTime;

  protected readonly filter = signal<'all' | 'unread'>('all');
  protected readonly page = linkedSignal({ source: this.filter, computation: () => 1 });
  protected readonly busy = signal(false);

  protected readonly notifications = rxResource({
    params: () => ({ page: this.page(), unread: this.filter() === 'unread' }),
    stream: ({ params }) => this.api.list(params.page, PAGE_SIZE, params.unread),
  });

  protected readonly items = linkedSignal<Page | undefined, AppNotification[]>({
    source: () => (this.notifications.hasValue() ? this.notifications.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  constructor() {
    // lista aduce și numărul de necitite: clopoțelul îl preia fără o cerere în plus
    effect(() => {
      if (this.notifications.hasValue()) this.center.sync(this.notifications.value().unreadCount);
    });
  }

  protected open(n: AppNotification) {
    if (!n.read) this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    this.center.open(n);
  }

  protected markAll() {
    this.busy.set(true);
    this.center.markRead().subscribe({
      next: () => {
        this.busy.set(false);
        if (this.filter() === 'unread') this.notifications.reload();
        else this.items.update((list) => list.map((x) => ({ ...x, read: true })));
      },
      error: () => this.busy.set(false),
    });
  }
}
