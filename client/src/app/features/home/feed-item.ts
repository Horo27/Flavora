import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { FeedItem } from '../../core/api/models';
import { timeAgo } from '../../shared/notifications';
import { RecipeCard } from '../../shared/recipe-card';

/**
 * Un element din „Din fluxul tău” (U8): o rețetă nouă (cardul obișnuit, cu „Rețetă nouă · acum 2 ore”)
 * sau un „Am gătit-o” (poza celui care a gătit, cu nota lui), cu link spre tabul „Am gătit-o” al rețetei.
 */
@Component({
  selector: 'app-feed-item',
  imports: [RouterLink, MatIconModule, RecipeCard],
  template: `
    @let i = item();
    @if (i.kind === 'RECIPE') {
      <app-recipe-card [recipe]="i.recipe">
        <p class="caption"><mat-icon inline aria-hidden="true">restaurant_menu</mat-icon> Rețetă nouă · {{ ago(i.createdAt) }}</p>
      </app-recipe-card>
    } @else {
      <a class="card" [routerLink]="['/recipes', i.recipe.id]" [queryParams]="{ tab: 'gatit' }">
        <div class="cover">
          @if (i.cookLog.photoUrl) {
            <img [src]="i.cookLog.photoUrl" [alt]="'Ce a gătit ' + i.cookLog.author.displayName" loading="lazy" />
          } @else {
            <mat-icon class="placeholder" aria-hidden="true">soup_kitchen</mat-icon>
          }
        </div>
        <div class="body">
          <h3><span class="who">{{ i.cookLog.author.displayName }}</span> a gătit „{{ i.recipe.title }}”</h3>
          @if (i.cookLog.note) {
            <p class="note">„{{ i.cookLog.note }}”</p>
          }
          <p class="caption"><mat-icon inline aria-hidden="true">soup_kitchen</mat-icon> Am gătit-o · {{ ago(i.createdAt) }}</p>
        </div>
      </a>
    }
  `,
  styles: `
    :host { display: block; }
    .caption { display: flex; align-items: center; gap: 4px; margin: 6px 0 0; color: var(--mat-sys-primary); font: var(--mat-sys-label-medium); }
    .card { display: block; border-radius: 16px; overflow: hidden; background: var(--mat-sys-surface-container-low); color: inherit; text-decoration: none; height: 100%; }
    .card:hover { background: var(--mat-sys-surface-container); }
    .cover { aspect-ratio: 4 / 3; background: var(--mat-sys-secondary-container); display: grid; place-items: center; }
    .cover img { width: 100%; height: 100%; object-fit: cover; }
    .placeholder { font-size: 48px; width: 48px; height: 48px; color: var(--mat-sys-on-secondary-container); }
    .body { padding: 12px 16px 16px; }
    h3 { margin: 0 0 6px; font: var(--mat-sys-title-medium); }
    .who { color: var(--mat-sys-primary); }
    .note {
      margin: 0; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-medium);
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
  `,
})
export class FeedItemCard {
  readonly item = input.required<FeedItem>();
  protected readonly ago = (iso: string) => timeAgo(iso);
}
