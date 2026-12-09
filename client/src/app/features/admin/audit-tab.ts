import { Component, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../core/api/admin.api';
import type { AuditEntry, Paginated } from '../../core/api/models';
import { auditSummary } from '../../shared/admin';
import { formatDateTime } from '../../shared/labels';
import { splitLink } from '../../shared/moderation';

/** Jurnalul de audit (Q8): cine a făcut ce, de la cele mai noi. */
@Component({
  selector: 'app-audit-tab',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <div class="row head">
      <p class="muted intro">Deciziile de moderare, rolurile, suspendările, catalogul și conturile șterse.</p>
      <button mat-button (click)="reload()" [disabled]="list.isLoading()"><mat-icon>refresh</mat-icon> Reîncarcă</button>
    </div>
    @if (list.error()) {
      <p class="error-text" role="alert">Jurnalul nu s-a putut încărca.</p>
    } @else if (!list.hasValue()) {
      <mat-spinner diameter="40" />
    } @else {
      <ol class="entries">
        @for (e of items(); track e.id) {
          @let s = summary(e);
          <li class="entry">
            <div class="muted meta">{{ dateTime(e.createdAt) }} · {{ e.actor?.displayName ?? 'Sistem' }}</div>
            <div class="title">{{ s.title }}</div>
            @if (e.target?.link; as link) {
              @let l = split(link);
              <a class="detail" [routerLink]="l.path" [queryParams]="l.queryParams">{{ s.detail }}</a>
            } @else {
              <div class="detail muted">{{ s.detail }}</div>
            }
          </li>
        } @empty {
          <li class="empty-state">Jurnalul e gol.</li>
        }
      </ol>
      @if (items().length < list.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="list.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    .head { justify-content: space-between; }
    .intro { margin: 0; }
    .head button, .more { min-height: 44px; }
    .entries { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; }
    .entry { padding: 12px 0; border-bottom: 1px solid var(--mat-sys-outline-variant); overflow-wrap: anywhere; }
    .meta { font: var(--mat-sys-body-small); }
    .title { font: var(--mat-sys-title-small); margin: 2px 0; }
    .detail { font: var(--mat-sys-body-medium); }
    a.detail { color: var(--mat-sys-primary); }
    .more { display: block; margin: 16px auto 0; }
  `,
})
export class AuditTab {
  private readonly api = inject(AdminApi);

  protected readonly dateTime = formatDateTime;
  protected readonly summary = auditSummary;
  protected readonly split = splitLink;

  private readonly version = signal(0);
  protected readonly page = linkedSignal({ source: this.version, computation: () => 1 });

  protected readonly list = rxResource({
    params: () => ({ page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.audit(params.page),
  });

  protected readonly items = linkedSignal<Paginated<AuditEntry> | undefined, AuditEntry[]>({
    source: () => (this.list.hasValue() ? this.list.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected reload() {
    this.version.update((v) => v + 1);
  }
}
