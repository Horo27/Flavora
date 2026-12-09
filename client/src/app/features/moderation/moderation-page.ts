import { Component, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import type { DecisionResult, Paginated, QueueGroup } from '../../core/api/models';
import { ModerationApi } from '../../core/api/moderation.api';
import { AuthService } from '../../core/auth/auth.service';
import {
  CONTENT_STATUS_LABELS, countText, formatDate, MODERATION_ACTION_LABELS, REPORT_KIND_LABELS, REPORT_REASON_LABELS,
} from '../../shared/labels';
import { splitLink } from '../../shared/moderation';
import { DecisionDialog } from './decision-dialog';

/** Coada de moderare (M2): raportările deschise, grupate pe conținut, de la cele mai urgente. */
@Component({
  selector: 'app-moderation-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <h1>Moderare</h1>
    <p class="muted intro">
      Raportările deschise, grupate pe conținut. Sus sunt cele mai urgente (pericol pentru sănătate, raportori cu experiență), apoi cele mai vechi.
    </p>

    @if (queue.error()) {
      <p class="error-text" role="alert">Coada nu s-a putut încărca. Reîncarcă pagina.</p>
    } @else if (!queue.hasValue()) {
      <mat-spinner diameter="40" />
    } @else {
      <p class="muted">{{ count(queue.value().total, 'conținut raportat', 'conținuturi raportate') }}</p>
      <div class="queue">
        @for (g of items(); track g.targetType + g.targetId) {
          <article class="group" [class.urgent]="g.priority >= 100">
            <div class="top row">
              <span class="chip kind">{{ kinds[g.targetType] }}</span>
              <span class="chip priority">Prioritate {{ g.priority }}</span>
              <span class="muted">{{ count(g.reportsCount, 'raportare', 'raportări') }} · din {{ date(g.oldestAt) }}</span>
            </div>

            @if (g.target; as t) {
              @let link = split(t.preview.link);
              <div class="preview">
                @if (t.preview.photoUrl) {
                  <img [src]="t.preview.photoUrl" alt="" loading="lazy" />
                }
                <div class="body">
                  <a class="title" [routerLink]="link.path" [queryParams]="link.queryParams">{{ t.preview.title }}</a>
                  @if (g.targetType !== 'USER') {
                    <div class="muted author">de {{ t.preview.author.displayName }} (&#64;{{ t.preview.author.username }})</div>
                  } @else {
                    <div class="muted author">&#64;{{ t.preview.author.username }}</div>
                  }
                  @if (t.preview.text) {
                    <p class="text">{{ t.preview.text }}</p>
                  }
                  @if (t.status && t.status !== 'VISIBLE') {
                    <span class="chip status">{{ statuses[t.status] }}</span>
                  }
                </div>
              </div>
            } @else {
              <p class="muted">Conținutul nu mai există. Raportările se pot doar închide.</p>
            }

            <ul class="reports">
              @for (r of g.reports; track r.id) {
                <li>
                  <strong>{{ reasons[r.reason].label }}</strong><span class="muted"> · {{ date(r.createdAt) }}</span>
                  @if (r.details) {
                    <div class="details">„{{ r.details }}”</div>
                  }
                </li>
              }
            </ul>

            <div class="row decide">
              @if (isOwn(g)) {
                <span class="muted">E conținutul tău: decide alt moderator.</span>
              } @else {
                <button mat-flat-button (click)="decide(g)"><mat-icon>gavel</mat-icon> Decide</button>
              }
            </div>
          </article>
        } @empty {
          <div class="empty-state">
            <mat-icon>task_alt</mat-icon>
            <p>Nicio raportare deschisă. Totul e în regulă.</p>
          </div>
        }
      </div>
      @if (items().length < queue.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="queue.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    .intro { margin-top: -8px; max-width: 720px; }
    .queue { display: flex; flex-direction: column; gap: 16px; }
    .group {
      display: flex; flex-direction: column; gap: 12px;
      padding: 16px; border-radius: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-low);
    }
    .group.urgent { border-color: var(--mat-sys-error); }
    .top { gap: 8px; }
    .chip {
      display: inline-block; padding: 2px 10px; border-radius: 999px;
      font: var(--mat-sys-label-large);
      background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container);
    }
    .urgent .priority { background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container); }
    .status { background: var(--mat-sys-surface-container-highest); color: var(--mat-sys-on-surface-variant); margin-top: 4px; }
    .preview { display: flex; gap: 12px; align-items: flex-start; }
    .preview img { width: 88px; height: 88px; object-fit: cover; border-radius: 12px; flex: none; }
    .body { min-width: 0; }
    .title { font: var(--mat-sys-title-medium); color: var(--mat-sys-primary); overflow-wrap: anywhere; }
    .author { font: var(--mat-sys-body-medium); }
    .text {
      margin: 6px 0 0; white-space: pre-line; overflow-wrap: anywhere;
      display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden;
    }
    .reports { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
    .details { font: var(--mat-sys-body-medium); overflow-wrap: anywhere; }
    .decide { justify-content: flex-end; }
    .decide button, .more { min-height: 44px; }
    .more { display: block; margin: 16px auto 0; }
    .empty-state mat-icon { font-size: 48px; width: 48px; height: 48px; }
    @media (max-width: 720px) {
      .preview img { width: 64px; height: 64px; }
      .decide button { width: 100%; }
    }
  `,
})
export class ModerationPage {
  private readonly api = inject(ModerationApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly count = countText;
  protected readonly date = formatDate;
  protected readonly split = splitLink;
  protected readonly kinds = REPORT_KIND_LABELS;
  protected readonly reasons = REPORT_REASON_LABELS;
  protected readonly statuses = CONTENT_STATUS_LABELS;

  /** crește după o decizie, ca lista să se reîncarce de la prima pagină */
  private readonly version = signal(0);
  protected readonly page = linkedSignal({ source: this.version, computation: () => 1 });

  protected readonly queue = rxResource({
    params: () => ({ page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.queue(params.page),
  });

  /** Paginile încărcate până acum („Arată mai multe” adaugă următoarea). */
  protected readonly items = linkedSignal<Paginated<QueueGroup> | undefined, QueueGroup[]>({
    source: () => (this.queue.hasValue() ? this.queue.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected isOwn(g: QueueGroup) {
    return g.target?.preview.author.id === this.auth.user()?.id;
  }

  protected decide(group: QueueGroup) {
    this.dialog
      .open<DecisionDialog, QueueGroup, DecisionResult>(DecisionDialog, { data: group, width: '560px', maxWidth: '95vw', autoFocus: 'first-heading' })
      .afterClosed()
      .subscribe((result) => {
        // reîncărcăm și la renunțare: între timp poate a decis alt moderator
        this.version.update((v) => v + 1);
        if (!result) return;
        const action = MODERATION_ACTION_LABELS[result.decision.action].label;
        const closed = countText(result.closedReports, 'raportare închisă', 'raportări închise');
        this.snack.open(`Decizia „${action}” a fost salvată: ${closed}.`, undefined, { duration: 4000 });
      });
  }
}
