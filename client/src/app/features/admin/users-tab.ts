import { Component, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { AdminApi } from '../../core/api/admin.api';
import type { AdminUser, Paginated } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { canBeInfluencer } from '../../shared/admin';
import { apiErrorMessage } from '../../shared/errors';
import { countText, formatDateTime, ROLE_LABELS } from '../../shared/labels';
import { SuspendDialog } from './suspend-dialog';

/** Conturile (A1): căutare, numirea ca Influencer, suspendarea și ridicarea ei. */
@Component({
  selector: 'app-users-tab',
  imports: [
    ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule,
  ],
  template: `
    <mat-form-field class="search" subscriptSizing="dynamic">
      <mat-label>Caută după nume sau nume de utilizator</mat-label>
      <mat-icon matPrefix>search</mat-icon>
      <input matInput [formControl]="search" type="search" />
    </mat-form-field>

    @if (list.error()) {
      <p class="error-text" role="alert">Conturile nu s-au putut încărca.</p>
    } @else if (!list.hasValue()) {
      <mat-spinner diameter="40" />
    } @else {
      <p class="muted">{{ count(list.value().total, 'cont', 'conturi') }}</p>
      <div class="users">
        @for (u of items(); track u.id) {
          <article class="user">
            <div class="who">
              @if (u.avatarUrl) {
                <img class="avatar" [src]="u.avatarUrl" alt="" />
              } @else {
                <mat-icon class="avatar placeholder">person</mat-icon>
              }
              <div class="names">
                <a [routerLink]="['/u', u.username]" class="name">{{ u.displayName }}</a>
                <div class="muted">&#64;{{ u.username }} · {{ u.email }}</div>
              </div>
            </div>
            <div class="row chips">
              <span class="chip" [class.staff]="u.role !== 'USER'">{{ roles[u.role] }}</span>
              <span class="chip">{{ u.rankLabel }}</span>
              <span class="chip">{{ count(u.points, 'punct', 'puncte') }}</span>
              @if (u.suspendedUntil) {
                <span class="chip suspended">Suspendat până la {{ dateTime(u.suspendedUntil) }}</span>
              }
            </div>
            @if (u.role !== 'ADMIN' && u.id !== me()) {
              <div class="row actions">
                @if (u.role === 'INFLUENCER') {
                  <button mat-stroked-button (click)="setRole(u, 'USER')" [disabled]="busy() === u.id">Retrage rolul de Influencer</button>
                } @else if (canPromote(u)) {
                  <button mat-flat-button (click)="setRole(u, 'INFLUENCER')" [disabled]="busy() === u.id">
                    <mat-icon>verified</mat-icon> Numește Influencer
                  </button>
                } @else {
                  <span class="muted hint">Rolul de Influencer: doar de la rangul Bucătar-șef.</span>
                }
                @if (u.suspendedUntil) {
                  <button mat-stroked-button (click)="lift(u)" [disabled]="busy() === u.id">Ridică suspendarea</button>
                } @else {
                  <button mat-button class="danger" (click)="suspend(u)" [disabled]="busy() === u.id"><mat-icon>block</mat-icon> Suspendă</button>
                }
              </div>
            }
          </article>
        } @empty {
          <p class="empty-state">Niciun cont nu se potrivește.</p>
        }
      </div>
      @if (items().length < list.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="list.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    .search { width: 100%; max-width: 480px; margin-bottom: 8px; }
    .users { display: flex; flex-direction: column; gap: 12px; }
    .user {
      display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-radius: 16px;
      border: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container-low);
    }
    .who { display: flex; gap: 12px; align-items: center; min-width: 0; }
    .avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex: none; }
    .placeholder { display: grid; place-items: center; background: var(--mat-sys-secondary-container); font-size: 28px; }
    .names { min-width: 0; }
    .name { font: var(--mat-sys-title-medium); color: var(--mat-sys-primary); }
    .names .muted { font: var(--mat-sys-body-medium); overflow-wrap: anywhere; }
    .chips { gap: 6px; }
    .chip {
      display: inline-block; padding: 2px 10px; border-radius: 999px; font: var(--mat-sys-label-large);
      background: var(--mat-sys-surface-container-highest); color: var(--mat-sys-on-surface-variant);
    }
    .chip.staff { background: var(--mat-sys-tertiary-container); color: var(--mat-sys-on-tertiary-container); }
    .chip.suspended { background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container); }
    .actions { gap: 8px; }
    .actions button, .more { min-height: 44px; }
    .hint { font: var(--mat-sys-body-medium); }
    .danger { color: var(--mat-sys-error); }
    .more { display: block; margin: 16px auto 0; }
  `,
})
export class UsersTab {
  private readonly api = inject(AdminApi);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly auth = inject(AuthService);

  protected readonly count = countText;
  protected readonly dateTime = formatDateTime;
  protected readonly roles = ROLE_LABELS;
  protected readonly canPromote = (u: AdminUser) => canBeInfluencer(u.rank);
  protected readonly me = () => this.auth.user()?.id;

  protected readonly search = new FormControl('', { nonNullable: true });
  private readonly query = toSignal(this.search.valueChanges.pipe(debounceTime(300), map((q) => q.trim()), distinctUntilChanged()), { initialValue: '' });
  /** crește după o modificare, ca lista să se reîncarce de la prima pagină */
  private readonly version = signal(0);
  protected readonly page = linkedSignal({ source: () => [this.query(), this.version()], computation: () => 1 });
  protected readonly busy = signal<string | null>(null);

  protected readonly list = rxResource({
    params: () => ({ q: this.query(), page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.users(params.q, params.page),
  });

  protected readonly items = linkedSignal<Paginated<AdminUser> | undefined, AdminUser[]>({
    source: () => (this.list.hasValue() ? this.list.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected setRole(u: AdminUser, role: 'USER' | 'INFLUENCER') {
    const question =
      role === 'INFLUENCER'
        ? `${u.displayName} (@${u.username}) devine Influencer și va putea modera conținutul raportat. Continui?`
        : `${u.displayName} (@${u.username}) nu va mai putea modera conținutul raportat. Retragi rolul de Influencer?`;
    if (!confirm(question)) return;
    this.run(u, this.api.setRole(u.id, role), role === 'INFLUENCER' ? `${u.displayName} este acum Influencer` : `${u.displayName} nu mai este Influencer`);
  }

  protected lift(u: AdminUser) {
    if (!confirm(`Ridici suspendarea pentru @${u.username}?`)) return;
    this.run(u, this.api.liftSuspension(u.id), `Suspendarea pentru @${u.username} a fost ridicată`);
  }

  protected suspend(u: AdminUser) {
    this.dialog
      .open<SuspendDialog, AdminUser, AdminUser>(SuspendDialog, { data: u, width: '480px', maxWidth: '95vw', autoFocus: 'first-heading' })
      .afterClosed()
      .subscribe((updated) => {
        if (!updated) return;
        this.version.update((v) => v + 1);
        this.snack.open(`Contul @${u.username} e suspendat până la ${formatDateTime(updated.suspendedUntil!)}`, undefined, { duration: 4000 });
      });
  }

  private run(u: AdminUser, request: ReturnType<AdminApi['setRole']>, success: string) {
    this.busy.set(u.id);
    request.subscribe({
      next: () => {
        this.busy.set(null);
        this.version.update((v) => v + 1);
        this.snack.open(success, undefined, { duration: 4000 });
      },
      error: (err) => {
        this.busy.set(null);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }
}
