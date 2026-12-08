import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { RecipesApi } from '../../core/api/recipes.api';
import { apiErrorMessage } from '../../shared/errors';
import { countText, DIFFICULTY_LABELS, formatMinutes } from '../../shared/labels';
import { equivalent, formatAmount, scaleQuantity } from '../../shared/units';

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 50; // ca în server (CreateRecipeBody.servings)

/**
 * Pagina rețetei, cu selectorul de porții și cantitățile în unități uzuale și metrice (U4, CS5).
 * Urmează în sprinturile viitoare: tabul „Am gătit-o” (U9), tabul „Ajutor” cu sfatul util fixat sus
 * (U10, U11), modul pas cu pas (U5).
 */
@Component({
  selector: 'app-recipe-detail-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatChipsModule, MatProgressSpinnerModule],
  template: `
    @if (recipe.isLoading()) {
      <mat-spinner diameter="40" />
    } @else if (recipe.error()) {
      <div class="empty-state">
        <h1>Rețeta nu a fost găsită</h1>
        <a mat-flat-button routerLink="/">Înapoi acasă</a>
      </div>
    } @else if (recipe.hasValue()) {
      @let r = recipe.value();
      @if (r.images.length) {
        <div class="gallery">
          @for (img of r.images; track img.id) {
            <img [src]="img.url" [alt]="r.title" />
          }
        </div>
      }

      <h1>{{ r.title }}</h1>
      <p class="muted">
        de <a [routerLink]="['/u', r.author.username]">{{ r.author.displayName }}</a> · {{ r.author.rankLabel }}
      </p>

      @if (r.status === 'HIDDEN') {
        <p class="error-text">Rețeta este ascunsă de moderatori și nu este vizibilă celorlalți.</p>
      }

      <div class="facts">
        <span><mat-icon>schedule</mat-icon>{{ minutes(r.prepMinutes) }}</span>
        <span><mat-icon>signal_cellular_alt</mat-icon>{{ difficulty[r.difficulty] }}</span>
        <span><mat-icon>soup_kitchen</mat-icon>{{ r.cookedCount }} au gătit-o</span>
      </div>

      <mat-chip-set aria-label="Categorie și tehnici">
        <mat-chip>{{ r.category.name }}</mat-chip>
        @for (t of r.techniques; track t.id) {
          <mat-chip>{{ t.name }}</mat-chip>
        }
      </mat-chip-set>

      @if (r.isAuthor) {
        <div class="row author-actions">
          <a mat-stroked-button [routerLink]="['/recipes', r.id, 'edit']"><mat-icon>edit</mat-icon> Editează</a>
          @if (shareLink(); as link) {
            <button mat-stroked-button (click)="copy(link)"><mat-icon>link</mat-icon> Copiază linkul</button>
          }
          <button mat-button class="danger" (click)="remove(r.id)"><mat-icon>delete</mat-icon> Șterge</button>
        </div>
      }

      @if (r.description) {
        <p class="description">{{ r.description }}</p>
      }

      <div class="columns">
        <section>
          <h2>Ingrediente</h2>
          <div class="servings">
            <button mat-icon-button (click)="setServings(servings() - 1)" [disabled]="servings() <= minServings" aria-label="Mai puține porții">
              <mat-icon>remove</mat-icon>
            </button>
            <span class="count" aria-live="polite">{{ servingsText(servings()) }}</span>
            <button mat-icon-button (click)="setServings(servings() + 1)" [disabled]="servings() >= maxServings" aria-label="Mai multe porții">
              <mat-icon>add</mat-icon>
            </button>
          </div>
          @if (servings() !== r.servings) {
            <button mat-button class="reset" (click)="setServings(r.servings)">Revino la {{ servingsText(r.servings) }}</button>
          }
          <ul class="ingredients">
            @for (i of ingredients(); track i.ingredientId) {
              <li>
                <strong>{{ i.amount }}</strong>
                @if (i.equivalent) {
                  <span class="muted"> ({{ i.equivalent }})</span>
                }
                {{ i.name }}
                @if (i.note) {
                  <span class="muted">, {{ i.note }}</span>
                }
              </li>
            }
          </ul>
        </section>
        <section>
          <h2>Mod de preparare</h2>
          <ol class="steps">
            @for (s of r.steps; track s.position) {
              <li>{{ s.text }}</li>
            }
          </ol>
        </section>
      </div>
    }
  `,
  styles: `
    .gallery { display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x mandatory; border-radius: 16px; margin-bottom: 8px; }
    .gallery img { height: 320px; max-width: 90%; object-fit: cover; border-radius: 16px; scroll-snap-align: start; }
    .facts { display: flex; flex-wrap: wrap; gap: 16px; margin: 12px 0; }
    .facts span { display: inline-flex; align-items: center; gap: 4px; }
    .author-actions { margin: 16px 0; }
    .danger { color: var(--mat-sys-error); }
    .description { font: var(--mat-sys-body-large); white-space: pre-line; }
    .columns { display: grid; grid-template-columns: minmax(240px, 1fr) 2fr; gap: 32px; }
    .servings { display: inline-flex; align-items: center; gap: 4px; padding: 2px; border-radius: 999px; background: var(--mat-sys-surface-container); }
    .servings button { --mat-icon-button-state-layer-size: 44px; } /* ținte de atingere de cel puțin 44 px pe telefon (Q2) */
    .servings .count { min-width: 6.5em; text-align: center; font: var(--mat-sys-title-medium); }
    .reset { display: block; margin-top: 4px; }
    .ingredients { list-style: none; padding: 0; margin: 8px 0 0; }
    .ingredients li { padding: 10px 0; border-bottom: 1px solid var(--mat-sys-outline-variant); font-size: 1.1rem; }
    .steps { padding-left: 24px; margin: 0; }
    .steps li { margin-bottom: 16px; font-size: 1.15rem; line-height: 1.6; }
    @media (max-width: 720px) { .columns { grid-template-columns: 1fr; gap: 0; } .gallery img { height: 240px; } }
  `,
})
export class RecipeDetailPage {
  private readonly api = inject(RecipesApi);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  readonly id = input.required<string>();
  /** ?share=<token> pentru rețetele „doar cu link” */
  readonly share = input<string>();

  protected readonly difficulty = DIFFICULTY_LABELS;
  protected readonly minutes = formatMinutes;
  protected readonly minServings = MIN_SERVINGS;
  protected readonly maxServings = MAX_SERVINGS;
  protected readonly servingsText = (n: number) => countText(n, 'porție', 'porții');

  protected readonly recipe = rxResource({
    params: () => ({ id: this.id(), share: this.share() }),
    stream: ({ params }) => this.api.get(params.id, params.share).pipe(map((res) => res.recipe)),
  });

  protected readonly shareLink = computed(() => {
    const r = this.recipe.hasValue() ? this.recipe.value() : null;
    if (!r || r.visibility === 'PRIVATE') return null;
    const base = `${location.origin}/recipes/${r.id}`;
    return r.visibility === 'UNLISTED' && r.shareToken ? `${base}?share=${r.shareToken}` : base;
  });

  /** Porțiile alese; revin la cele ale rețetei când se încarcă altă rețetă. */
  protected readonly servings = linkedSignal(() => (this.recipe.hasValue() ? this.recipe.value().servings : MIN_SERVINGS));

  /** Cantitățile recalculate pentru porțiile alese (U4), doar în client. */
  protected readonly ingredients = computed(() => {
    if (!this.recipe.hasValue()) return [];
    const r = this.recipe.value();
    return r.ingredients.map((i) => {
      const quantity = scaleQuantity(i.quantity, r.servings, this.servings());
      return { ...i, amount: formatAmount(quantity, i.unit), equivalent: equivalent(quantity, i.unit, i) };
    });
  });

  protected setServings(n: number) {
    this.servings.set(Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, n)));
  }

  protected async copy(link: string) {
    await navigator.clipboard.writeText(link);
    this.snack.open('Linkul a fost copiat', undefined, { duration: 2500 });
  }

  protected remove(id: string) {
    if (!confirm('Sigur vrei să ștergi rețeta?')) return;
    this.api.delete(id).subscribe({
      next: () => {
        this.snack.open('Rețeta a fost ștearsă', undefined, { duration: 2500 });
        void this.router.navigateByUrl('/');
      },
      error: (err) => this.snack.open(apiErrorMessage(err), 'OK'),
    });
  }
}
