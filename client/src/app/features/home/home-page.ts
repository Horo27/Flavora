import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { FollowsApi } from '../../core/api/follows.api';
import type { FeedItem, FeedPage } from '../../core/api/models';
import { RecipesApi } from '../../core/api/recipes.api';
import { AuthService } from '../../core/auth/auth.service';
import { RecipeCard } from '../../shared/recipe-card';
import { FeedItemCard } from './feed-item';

/**
 * Acasă. Pentru cine urmărește pe cineva, întâi „Din fluxul tău” (U8): rețetele noi și „Am gătit-o”-urile
 * celor urmăriți. Apoi, pentru toți, rețetele populare și cele noi (Scenariul 1).
 */
@Component({
  selector: 'app-home-page',
  imports: [RecipeCard, FeedItemCard, RouterLink, MatButtonModule, MatProgressSpinnerModule],
  template: `
    <section class="hero">
      <h1>Ce gătim azi{{ auth.user() ? ', ' + auth.user()!.displayName : '' }}?</h1>
      <p class="muted">Rețete încercate de alții, cu sfaturi de la cei care le-au gătit deja.</p>
      <div class="row">
        <a mat-flat-button routerLink="/search">Caută o rețetă</a>
        <a mat-stroked-button routerLink="/recipes/new">Publică rețeta ta</a>
      </div>
    </section>

    @if (feedItems().length) {
      <h2>Din fluxul tău</h2>
      <div class="recipe-grid">
        @for (item of feedItems(); track item.kind + item.id) {
          <app-feed-item [item]="item" />
        }
      </div>
      @if (nextCursor()) {
        <button mat-stroked-button class="more" (click)="loadMore()" [disabled]="loadingMore()">Arată mai multe</button>
      }
    } @else if (feedPage()?.followingCount === 0) {
      <p class="muted hint">Urmărește bucătarii care îți plac (butonul „Urmărește” din profilul lor) și vei vedea aici ce publică și ce gătesc.</p>
    }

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
    .hint { margin: 16px 4px 0; }
    .more { display: block; margin: 16px auto 0; min-height: 44px; }
  `,
})
export class HomePage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(RecipesApi);
  private readonly follows = inject(FollowsApi);

  protected readonly popular = rxResource({ stream: () => this.api.list({ sort: 'popular', pageSize: 8 }) });
  protected readonly latest = rxResource({ stream: () => this.api.list({ sort: 'new', pageSize: 8 }) });

  /** Prima pagină a fluxului (U8), doar pentru cine e logat; se reîncarcă la schimbarea contului. */
  protected readonly feed = rxResource({
    params: () => this.auth.user()?.id,
    stream: () => this.follows.feed(),
  });
  /** undefined cât se încarcă, la eroare (fluxul e opțional pe Acasă) și pentru vizitatori */
  protected readonly feedPage = computed(() => (this.feed.hasValue() ? this.feed.value() : undefined));
  /** paginile încărcate cu „Arată mai multe” */
  private readonly more = linkedSignal<FeedPage | undefined, FeedItem[]>({ source: this.feedPage, computation: () => [] });
  protected readonly nextCursor = linkedSignal<FeedPage | undefined, string | null>({
    source: this.feedPage,
    computation: (page) => page?.nextCursor ?? null,
  });
  protected readonly loadingMore = signal(false);
  protected readonly feedItems = computed(() => [...(this.feedPage()?.items ?? []), ...this.more()]);

  protected loadMore() {
    const cursor = this.nextCursor();
    if (!cursor) return;
    this.loadingMore.set(true);
    this.follows.feed(cursor).subscribe({
      next: (page) => {
        this.more.update((items) => [...items, ...page.items]);
        this.nextCursor.set(page.nextCursor);
        this.loadingMore.set(false);
      },
      error: () => this.loadingMore.set(false),
    });
  }
}
