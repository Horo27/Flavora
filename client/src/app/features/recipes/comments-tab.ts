import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import type { Paginated, RecipeComment } from '../../core/api/models';
import { SocialApi } from '../../core/api/social.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';
import { ReportMenu } from '../../shared/report-menu';
import { formatDate } from '../../shared/labels';

const COMMENT_MAX = 1000; // ca în server (social/schemas.ts)

/** Tabul „Comentarii” (U6): comentariile rețetei, cele mai noi primele, și formularul. */
@Component({
  selector: 'app-comments-tab',
  imports: [
    ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule,
    ReportMenu,
  ],
  template: `
    @if (!auth.isLoggedIn()) {
      <a mat-stroked-button class="login" [routerLink]="['/login']" [queryParams]="{ returnUrl: router.url }">
        <mat-icon>chat</mat-icon> Intră în cont ca să comentezi
      </a>
    } @else if (canWrite()) {
      <form class="write" [formGroup]="form" (ngSubmit)="send()">
        <mat-form-field>
          <mat-label>Comentariul tău</mat-label>
          <textarea matInput formControlName="text" rows="2" [maxlength]="commentMax"></textarea>
          <mat-hint align="end">{{ text.value.length }} / {{ commentMax }}</mat-hint>
        </mat-form-field>
        @if (error()) {
          <p class="error-text" role="alert">{{ error() }}</p>
        }
        <button mat-flat-button type="submit" [disabled]="busy()">Comentează</button>
      </form>
    }

    @if (comments.error()) {
      <p class="error-text">Nu am putut încărca comentariile. Încearcă din nou.</p>
    } @else if (!comments.hasValue() && comments.isLoading()) {
      <mat-spinner diameter="32" />
    } @else {
      <ul class="list">
        @for (c of items(); track c.id) {
          <li>
            <div class="meta-row">
              <p class="meta">
                <a [routerLink]="['/u', c.author.username]">{{ c.author.displayName }}</a> · {{ c.author.rankLabel }} · {{ date(c.createdAt) }}
              </p>
              <app-report-menu targetType="COMMENT" [targetId]="c.id" [authorId]="c.author.id" [share]="share()" />
            </div>
            <p class="text">{{ c.text }}</p>
            @if (c.author.id === auth.user()?.id) {
              <button mat-button class="delete" (click)="remove(c)" [disabled]="deleting() === c.id">
                <mat-icon>delete</mat-icon> Șterge
              </button>
            }
          </li>
        } @empty {
          <p class="empty-state">Niciun comentariu încă.</p>
        }
      </ul>
      @if (comments.hasValue() && items().length < comments.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="comments.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    :host { display: block; padding-top: 16px; }
    .login { min-height: 44px; margin-bottom: 16px; }
    .write { display: flex; flex-direction: column; margin-bottom: 16px; }
    .write button { align-self: flex-start; min-height: 44px; }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .list li { padding: 12px 16px; border-radius: 16px; background: var(--mat-sys-surface-container-low); }
    .meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .meta { margin: 0 0 4px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .text { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
    .delete { min-height: 44px; margin-top: 4px; color: var(--mat-sys-error); }
    .more { display: block; margin: 16px auto 0; min-height: 44px; }
  `,
})
export class CommentsTab {
  private readonly api = inject(SocialApi);
  private readonly snack = inject(MatSnackBar);
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);

  readonly recipeId = input.required<string>();
  readonly share = input<string>();
  readonly canWrite = input(false);
  /** crește când pagina vrea lista reîncărcată */
  readonly version = input(0);
  /** un comentariu adăugat sau șters: pagina reîncarcă lista și numărul din tab */
  readonly changed = output<void>();

  protected readonly date = formatDate;
  protected readonly commentMax = COMMENT_MAX;
  protected readonly text = new FormControl('', { nonNullable: true });
  /** [formGroup] e necesar ca (ngSubmit) să funcționeze; altfel browserul trimite formularul și reîncarcă pagina */
  protected readonly form = new FormGroup({ text: this.text });
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly deleting = signal<string | null>(null);

  protected readonly page = linkedSignal({ source: () => [this.recipeId(), this.version()], computation: () => 1 });

  protected readonly comments = rxResource({
    params: () => ({ id: this.recipeId(), share: this.share(), page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.comments(params.id, params.page, params.share),
  });

  protected readonly items = linkedSignal<Paginated<RecipeComment> | undefined, RecipeComment[]>({
    source: () => (this.comments.hasValue() ? this.comments.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected send() {
    const text = this.text.value.trim();
    if (!text) return this.error.set('Scrie un comentariu');
    this.error.set('');
    this.busy.set(true);
    this.api.comment(this.recipeId(), text).subscribe({
      next: () => {
        this.busy.set(false);
        this.form.reset();
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  protected remove(c: RecipeComment) {
    if (!confirm('Ștergi comentariul?')) return;
    this.deleting.set(c.id);
    this.api.deleteComment(c.id).subscribe({
      next: () => {
        this.deleting.set(null);
        this.snack.open('Comentariul a fost șters', undefined, { duration: 3000 });
        this.changed.emit();
      },
      error: (err) => {
        this.deleting.set(null);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }
}
