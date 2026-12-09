import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { RecipeSummary } from '../core/api/models';
import { DIFFICULTY_LABELS, formatMinutes } from './labels';

@Component({
  selector: 'app-recipe-card',
  imports: [RouterLink, MatIconModule],
  template: `
    @let r = recipe();
    <a class="card" [routerLink]="['/recipes', r.id]">
      <div class="cover">
        @if (r.coverUrl) {
          <img [src]="r.coverUrl" [alt]="r.title" loading="lazy" />
        } @else {
          <mat-icon class="placeholder" aria-hidden="true">restaurant</mat-icon>
        }
        @if (r.visibility !== 'PUBLIC') {
          <span class="badge">{{ r.visibility === 'PRIVATE' ? 'Privată' : 'Doar cu link' }}</span>
        }
      </div>
      <div class="body">
        <h3>{{ r.title }}</h3>
        <p class="meta">
          <span><mat-icon inline>schedule</mat-icon> {{ minutes(r.prepMinutes) }}</span>
          <span>{{ difficulty[r.difficulty] }}</span>
          <span [attr.aria-label]="r.cookedCount + ' au gătit-o'"><mat-icon inline aria-hidden="true">soup_kitchen</mat-icon> {{ r.cookedCount }}</span>
          <span [attr.aria-label]="r.likesCount + ' aprecieri'"><mat-icon inline aria-hidden="true">favorite</mat-icon> {{ r.likesCount }}</span>
        </p>
        <p class="author">de {{ r.author.displayName }}</p>
        <!-- conținut suplimentar, ex. ingredientele lipsă în „Ce am în frigider” -->
        <ng-content />
      </div>
    </a>
  `,
  styles: `
    .card { display: block; border-radius: 16px; overflow: hidden; background: var(--mat-sys-surface-container-low); color: inherit; text-decoration: none; height: 100%; }
    .card:hover { background: var(--mat-sys-surface-container); }
    .cover { position: relative; aspect-ratio: 4 / 3; background: var(--mat-sys-secondary-container); display: grid; place-items: center; }
    .cover img { width: 100%; height: 100%; object-fit: cover; }
    .placeholder { font-size: 48px; width: 48px; height: 48px; color: var(--mat-sys-on-secondary-container); }
    .badge { position: absolute; top: 8px; left: 8px; padding: 2px 10px; border-radius: 999px; font-size: 12px; background: var(--mat-sys-surface); }
    .body { padding: 12px 16px 16px; }
    h3 { margin: 0 0 6px; font: var(--mat-sys-title-medium); }
    .meta { display: flex; gap: 12px; margin: 0; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-medium); }
    .author { margin: 6px 0 0; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
  `,
})
export class RecipeCard {
  readonly recipe = input.required<RecipeSummary>();
  protected readonly difficulty = DIFFICULTY_LABELS;
  protected readonly minutes = formatMinutes;
}
