import { Component, computed, input, linkedSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { RecipeDetail } from '../../core/api/models';
import { countText } from '../../shared/labels';
import { equivalent, formatAmount, scaleQuantity } from '../../shared/units';

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 50; // ca în server (CreateRecipeBody.servings)

/** Ingredientele rețetei, cu selectorul de porții și cantitățile în unități uzuale și metrice (U4, CS5). */
@Component({
  selector: 'app-recipe-ingredients',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @let r = recipe();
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
          <!-- nota lipită de nume, altfel apare un spațiu înainte de virgulă: „ouă , doar gălbenușurile” -->
          {{ i.name }}@if (i.note) {<span class="muted">, {{ i.note }}</span>}
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    .servings { display: inline-flex; align-items: center; gap: 4px; padding: 2px; border-radius: 999px; background: var(--mat-sys-surface-container); }
    .servings button { --mat-icon-button-state-layer-size: 44px; } /* ținte de atingere de cel puțin 44 px pe telefon (Q2) */
    .servings .count { min-width: 6.5em; text-align: center; font: var(--mat-sys-title-medium); }
    .reset { display: block; margin-top: 4px; }
    .ingredients { list-style: none; padding: 0; margin: 8px 0 0; }
    .ingredients li { padding: 10px 0; border-bottom: 1px solid var(--mat-sys-outline-variant); font-size: 1.1rem; }
  `,
})
export class RecipeIngredients {
  readonly recipe = input.required<Pick<RecipeDetail, 'servings' | 'ingredients'>>();

  protected readonly minServings = MIN_SERVINGS;
  protected readonly maxServings = MAX_SERVINGS;
  protected readonly servingsText = (n: number) => countText(n, 'porție', 'porții');

  /** Porțiile alese; revin la cele ale rețetei când se încarcă altă rețetă (dar nu la reîncărcarea aceleiași). */
  protected readonly servings = linkedSignal(() => this.recipe().servings);

  /** Cantitățile recalculate pentru porțiile alese (U4), doar în client. */
  protected readonly ingredients = computed(() => {
    const r = this.recipe();
    return r.ingredients.map((i) => {
      const quantity = scaleQuantity(i.quantity, r.servings, this.servings());
      return { ...i, amount: formatAmount(quantity, i.unit), equivalent: equivalent(quantity, i.unit, i) };
    });
  });

  protected setServings(n: number) {
    this.servings.set(Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, n)));
  }
}
