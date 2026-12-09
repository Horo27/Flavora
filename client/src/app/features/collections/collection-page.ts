import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { CollectionsApi } from '../../core/api/collections.api';
import type { CollectionDetail, RecipeSummary } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';
import { countText } from '../../shared/labels';
import { RecipeCard } from '../../shared/recipe-card';
import { COLLECTION_NAME_MAX, collectionNameError } from './collection-name';

/** O colecție proprie (U7): rețetele salvate, scoaterea unei rețete, redenumirea și ștergerea colecției. */
@Component({
  selector: 'app-collection-page',
  imports: [
    ReactiveFormsModule, RouterLink, RecipeCard, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <a mat-button class="back" [routerLink]="profileLink()" [queryParams]="{ tab: 'colectii' }">
      <mat-icon>arrow_back</mat-icon> Colecțiile mele
    </a>

    @if (detail.error()) {
      <div class="empty-state"><h1>Colecția nu există</h1></div>
    } @else if (!detail.hasValue()) {
      <mat-spinner diameter="40" />
    } @else {
      @let c = detail.value().collection;
      @if (renaming()) {
        <form class="rename" [formGroup]="form" (ngSubmit)="rename()">
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Numele colecției</mat-label>
            <input matInput formControlName="name" [maxlength]="nameMax" />
          </mat-form-field>
          <button mat-flat-button type="submit" [disabled]="busy()">Salvează</button>
          <button mat-button type="button" (click)="renaming.set(false)" [disabled]="busy()">Renunță</button>
        </form>
      } @else {
        <h1>{{ c.name }}</h1>
      }
      <p class="muted">{{ count(c.recipesCount, 'rețetă', 'rețete') }}</p>
      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
      @if (!renaming()) {
        <div class="row actions">
          <button mat-stroked-button (click)="startRename(c.name)"><mat-icon>edit</mat-icon> Redenumește</button>
          <button mat-button class="danger" (click)="remove()" [disabled]="busy()"><mat-icon>delete</mat-icon> Șterge colecția</button>
        </div>
      }

      <div class="recipe-grid">
        @for (r of items(); track r.id) {
          <div class="item">
            <app-recipe-card [recipe]="r" />
            <button mat-button class="take-out" (click)="takeOut(r)" [disabled]="busy()">
              <mat-icon>bookmark_remove</mat-icon> Scoate din colecție
            </button>
          </div>
        } @empty {
          <p class="empty-state">Nicio rețetă aici. Pe pagina unei rețete, apasă „Salvează”.</p>
        }
      </div>
      @if (items().length < detail.value().recipes.total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="detail.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    .back { margin-bottom: 8px; min-height: 44px; }
    h1 { margin: 0; overflow-wrap: anywhere; }
    .rename { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; max-width: 560px; }
    .rename mat-form-field { flex: 1 1 220px; }
    .actions { margin: 8px 0 24px; }
    .actions button, .rename button, .take-out { min-height: 44px; }
    .danger { color: var(--mat-sys-error); }
    .item { display: flex; flex-direction: column; gap: 4px; }
    .take-out { align-self: flex-start; }
    .more { display: block; margin: 16px auto 0; min-height: 44px; }
  `,
})
export class CollectionPage {
  private readonly api = inject(CollectionsApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  readonly id = input.required<string>();

  protected readonly count = countText;
  protected readonly nameMax = COLLECTION_NAME_MAX;
  protected readonly name = new FormControl('', { nonNullable: true });
  /** [formGroup] e necesar ca (ngSubmit) să funcționeze; altfel browserul trimite formularul și reîncarcă pagina */
  protected readonly form = new FormGroup({ name: this.name });
  protected readonly renaming = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** crește după o modificare, ca lista să se reîncarce de la prima pagină */
  private readonly version = signal(0);

  protected readonly profileLink = computed(() => ['/u', this.auth.user()?.username ?? '']);
  protected readonly page = linkedSignal({ source: () => [this.id(), this.version()], computation: () => 1 });

  protected readonly detail = rxResource({
    params: () => ({ id: this.id(), page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.get(params.id, params.page),
  });

  /** Paginile încărcate până acum („Arată mai multe” adaugă următoarea). */
  protected readonly items = linkedSignal<CollectionDetail | undefined, RecipeSummary[]>({
    source: () => (this.detail.hasValue() ? this.detail.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.recipes.page === 1 ? res.recipes.items : [...(previous?.value ?? []), ...res.recipes.items];
    },
  });

  protected startRename(current: string) {
    this.name.setValue(current);
    this.error.set('');
    this.renaming.set(true);
  }

  protected rename() {
    const name = this.name.value.trim();
    const invalid = collectionNameError(name);
    if (invalid) return this.error.set(invalid);
    this.error.set('');
    this.busy.set(true);
    this.api.rename(this.id(), name).subscribe({
      next: () => {
        this.busy.set(false);
        this.renaming.set(false);
        this.version.update((v) => v + 1);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  protected takeOut(recipe: RecipeSummary) {
    this.busy.set(true);
    this.api.removeRecipe(this.id(), recipe.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.version.update((v) => v + 1);
        this.snack.open(`„${recipe.title}” a fost scoasă din colecție`, undefined, { duration: 3000 });
      },
      error: (err) => {
        this.busy.set(false);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }

  protected remove() {
    if (!confirm('Ștergi colecția? Rețetele rămân pe Flavora, doar lista ta dispare.')) return;
    this.busy.set(true);
    this.api.delete(this.id()).subscribe({
      next: () => {
        this.snack.open('Colecția a fost ștearsă', undefined, { duration: 3000 });
        void this.router.navigate(this.profileLink(), { queryParams: { tab: 'colectii' } });
      },
      error: (err) => {
        this.busy.set(false);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }
}
