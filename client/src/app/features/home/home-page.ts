import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { RecipesApi } from '../../core/api/recipes.api';
import { AuthService } from '../../core/auth/auth.service';
import { RecipeCard } from '../../shared/recipe-card';

/**
 * Acasă. Fluxul personalizat după utilizatorii urmăriți (U8) vine în Sprint 5;
 * până atunci afișăm rețetele populare și pe cele noi (Scenariul 1).
 */
@Component({
  selector: 'app-home-page',
  imports: [RecipeCard, RouterLink, MatButtonModule, MatProgressSpinnerModule],
  template: `
    <section class="hero">
      <h1>Ce gătim azi{{ auth.user() ? ', ' + auth.user()!.displayName : '' }}?</h1>
      <p class="muted">Rețete încercate de alții, cu sfaturi de la cei care le-au gătit deja.</p>
      <div class="row">
        <a mat-flat-button routerLink="/search">Caută o rețetă</a>
        <a mat-stroked-button routerLink="/recipes/new">Publică rețeta ta</a>
      </div>
    </section>

    <h2>Populare</h2>
    @if (popular.isLoading()) {
      <mat-spinner diameter="40" />
    } @else if (popular.error()) {
      <p class="error-text">Nu am putut încărca rețetele.</p>
    } @else {
      <div class="recipe-grid">
        @for (r of popular.value()?.items; track r.id) {
          <app-recipe-card [recipe]="r" />
        } @empty {
          <p class="empty-state">Încă nu există rețete. Fii primul care publică una!</p>
        }
      </div>
    }

    <h2>Cele mai noi</h2>
    <div class="recipe-grid">
      @for (r of latest.value()?.items; track r.id) {
        <app-recipe-card [recipe]="r" />
      }
    </div>
  `,
  styles: `
    .hero { padding: 24px; border-radius: 24px; background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); }
    .hero h1 { margin-top: 0; }
  `,
})
export class HomePage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(RecipesApi);

  protected readonly popular = rxResource({ stream: () => this.api.list({ sort: 'popular', pageSize: 8 }) });
  protected readonly latest = rxResource({ stream: () => this.api.list({ sort: 'new', pageSize: 8 }) });
}
