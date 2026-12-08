import { Component, computed, inject, input } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, map } from 'rxjs';
import type { Difficulty, RecipeSort } from '../../core/api/models';
import { RecipesApi } from '../../core/api/recipes.api';
import { TaxonomyApi } from '../../core/api/taxonomy.api';
import { DIFFICULTIES, DIFFICULTY_LABELS, TIME_LIMITS } from '../../shared/labels';
import { RecipeCard } from '../../shared/recipe-card';
import { FridgeSearch } from './fridge-search';

/**
 * Căutare, filtrare și sortare (CG3, U3), în două taburi: „După nume” și „Ce am în frigider”
 * (căutare după ingrediente, în `fridge-search.ts`). Tabul activ e în URL: /search?tab=frigider.
 */
@Component({
  selector: 'app-search-page',
  imports: [
    ReactiveFormsModule, RecipeCard, FridgeSearch, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatIconModule, MatButtonModule, MatPaginatorModule, MatProgressSpinnerModule, MatTabsModule,
  ],
  template: `
    <h1>Caută rețete</h1>
    <mat-tab-group [selectedIndex]="tabIndex()" (selectedIndexChange)="onTab($event)" animationDuration="0ms">
      <mat-tab label="După nume">
        <form [formGroup]="form" class="filters">
          <mat-form-field class="q">
            <mat-label>Nume rețetă</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="q" placeholder="ex. ciorbă, paste, omletă" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Tip de preparat</mat-label>
            <mat-select formControlName="categoryId">
              <mat-option [value]="null">Toate</mat-option>
              @for (c of categories(); track c.id) {
                <mat-option [value]="c.id">{{ c.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Dificultate</mat-label>
            <mat-select formControlName="difficulty">
              <mat-option [value]="null">Oricare</mat-option>
              @for (d of difficulties; track d) {
                <mat-option [value]="d">{{ difficultyLabels[d] }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Timp maxim</mat-label>
            <mat-select formControlName="maxMinutes">
              <mat-option [value]="null">Oricât</mat-option>
              @for (t of timeLimits; track t.minutes) {
                <mat-option [value]="t.minutes">{{ t.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Tehnică</mat-label>
            <mat-select formControlName="techniqueId">
              <mat-option [value]="null">Oricare</mat-option>
              @for (t of techniques(); track t.id) {
                <mat-option [value]="t.id">{{ t.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Sortează după</mat-label>
            <mat-select formControlName="sort">
              <mat-option value="new">Cele mai noi</mat-option>
              <mat-option value="popular">Popularitate</mat-option>
              <mat-option value="cooked">Cele mai gătite</mat-option>
            </mat-select>
          </mat-form-field>
        </form>

        @if (results.isLoading()) {
          <mat-spinner diameter="40" />
        } @else if (results.hasValue()) {
          @let res = results.value();
          <p class="muted">{{ res.total }} {{ res.total === 1 ? 'rețetă' : 'rețete' }}</p>
          <div class="recipe-grid">
            @for (r of res.items; track r.id) {
              <app-recipe-card [recipe]="r" />
            } @empty {
              <p class="empty-state">Nicio rețetă nu se potrivește. Încearcă alte filtre.</p>
            }
          </div>
          @if (res.total > res.pageSize) {
            <mat-paginator [length]="res.total" [pageSize]="res.pageSize" [pageIndex]="res.page - 1" [hidePageSize]="true" (page)="onPage($event)" />
          }
        }
      </mat-tab>
      <mat-tab label="Ce am în frigider">
        <app-fridge-search />
      </mat-tab>
    </mat-tab-group>
  `,
  styles: `
    .filters { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; margin: 16px 0; }
    .q { grid-column: 1 / -1; }
  `,
})
export class SearchPage {
  private readonly api = inject(RecipesApi);
  private readonly taxonomy = inject(TaxonomyApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** ?tab=frigider deschide direct „Ce am în frigider” */
  readonly tab = input<string>();
  protected readonly tabIndex = computed(() => (this.tab() === 'frigider' ? 1 : 0));

  protected readonly difficulties = DIFFICULTIES;
  protected readonly difficultyLabels = DIFFICULTY_LABELS;
  protected readonly timeLimits = TIME_LIMITS;
  protected readonly categories = toSignal(this.taxonomy.categories$, { initialValue: [] });
  protected readonly techniques = toSignal(this.taxonomy.techniques$, { initialValue: [] });

  protected readonly form = inject(FormBuilder).nonNullable.group({
    q: [''],
    categoryId: [null as number | null],
    difficulty: [null as Difficulty | null],
    maxMinutes: [null as number | null],
    techniqueId: [null as number | null],
    sort: ['new' as RecipeSort],
    page: [1],
  });

  private readonly filters = toSignal(
    this.form.valueChanges.pipe(
      debounceTime(300),
      map(() => this.form.getRawValue()),
    ),
    { initialValue: this.form.getRawValue() },
  );

  protected readonly results = rxResource({
    params: () => this.filters(),
    stream: ({ params: f }) =>
      this.api.list({
        q: f.q || undefined,
        categoryId: f.categoryId ?? undefined,
        difficulty: f.difficulty ?? undefined,
        maxMinutes: f.maxMinutes ?? undefined,
        techniqueId: f.techniqueId ?? undefined,
        sort: f.sort,
        page: f.page,
        pageSize: 12,
      }),
  });

  constructor() {
    // orice schimbare de filtru (în afară de pagină) revine la prima pagină
    const { page, ...filters } = this.form.controls;
    for (const control of Object.values(filters) as AbstractControl[]) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => page.setValue(1, { emitEvent: false }));
    }
  }

  protected onPage(e: PageEvent) {
    this.form.controls.page.setValue(e.pageIndex + 1);
  }

  protected onTab(index: number) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: index === 1 ? 'frigider' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
