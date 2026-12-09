import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { CookingApi } from '../../core/api/cooking.api';
import type { CookLog, Paginated } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';
import { ReportMenu } from '../../shared/report-menu';
import { formatDate } from '../../shared/labels';

/** Tabul „Am gătit-o” (U9): pozele și notele celor care au gătit rețeta, cele mai noi primele. */
@Component({
  selector: 'app-cooked-tab',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule, ReportMenu],
  template: `
    @if (logs.error()) {
      <p class="error-text">Nu am putut încărca lista. Încearcă din nou.</p>
    } @else if (!logs.hasValue() && logs.isLoading()) {
      <mat-spinner diameter="32" />
    } @else {
      <div class="grid">
        @for (log of items(); track log.id) {
          <article class="log">
            <div class="photo">
              @if (log.photoUrl) {
                <img [src]="log.photoUrl" [alt]="'Rețeta gătită de ' + log.author.displayName" loading="lazy" />
              } @else {
                <mat-icon aria-hidden="true">restaurant</mat-icon>
              }
            </div>
            <div class="body">
              @if (log.note) {
                <p class="note">„{{ log.note }}”</p>
              }
              <div class="meta-row">
                <p class="meta">
                  <a [routerLink]="['/u', log.author.username]">{{ log.author.displayName }}</a> · {{ date(log.createdAt) }}
                </p>
                <app-report-menu targetType="COOK_LOG" [targetId]="log.id" [authorId]="log.author.id" [share]="share()" />
              </div>
              @if (log.author.id === auth.user()?.id) {
                <button mat-button class="delete" (click)="remove(log)" [disabled]="deleting() === log.id">
                  <mat-icon>delete</mat-icon> Șterge
                </button>
              }
            </div>
          </article>
        } @empty {
          <p class="empty-state">Nimeni nu a marcat încă rețeta ca gătită. Fii primul!</p>
        }
      </div>
      @if (logs.hasValue() && items().length < logs.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="logs.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    :host { display: block; padding-top: 16px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
    .log { border-radius: 16px; overflow: hidden; background: var(--mat-sys-surface-container-low); display: flex; flex-direction: column; }
    .photo { aspect-ratio: 4 / 3; display: grid; place-items: center; background: var(--mat-sys-secondary-container); }
    .photo img { width: 100%; height: 100%; object-fit: cover; }
    .photo mat-icon { font-size: 40px; width: 40px; height: 40px; color: var(--mat-sys-on-secondary-container); }
    .body { padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
    .note { margin: 0; white-space: pre-line; }
    .meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .meta { margin: 0; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .delete { align-self: flex-start; min-height: 44px; color: var(--mat-sys-error); }
    .more { display: block; margin: 16px auto 0; min-height: 44px; }
  `,
})
export class CookedTab {
  private readonly api = inject(CookingApi);
  private readonly snack = inject(MatSnackBar);
  protected readonly auth = inject(AuthService);

  readonly recipeId = input.required<string>();
  readonly share = input<string>();
  /** crește când pagina vrea lista reîncărcată (ex. după un „Am gătit-o” nou) */
  readonly version = input(0);
  /** după ștergere: pagina reîncarcă rețeta, pentru cookedCount */
  readonly changed = output<void>();

  protected readonly date = formatDate;
  protected readonly deleting = signal<string | null>(null);
  protected readonly page = linkedSignal({ source: () => [this.recipeId(), this.version()], computation: () => 1 });

  protected readonly logs = rxResource({
    params: () => ({ id: this.recipeId(), share: this.share(), page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.list(params.id, params.page, params.share),
  });

  /** Paginile încărcate până acum („Arată mai multe” adaugă următoarea). */
  protected readonly items = linkedSignal<Paginated<CookLog> | undefined, CookLog[]>({
    source: () => (this.logs.hasValue() ? this.logs.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? []; // în timpul încărcării păstrăm ce era afișat
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected remove(log: CookLog) {
    if (!confirm('Ștergi acest „Am gătit-o”? Punctele primite pentru el se retrag.')) return;
    this.deleting.set(log.id);
    this.api.delete(log.id).subscribe({
      next: () => {
        this.deleting.set(null);
        this.snack.open('„Am gătit-o” a fost șters', undefined, { duration: 3000 });
        this.changed.emit();
      },
      error: (err) => {
        this.deleting.set(null);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }
}
