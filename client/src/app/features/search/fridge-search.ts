import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule, type MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, type ParamMap } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';
import type { Difficulty, Ingredient } from '../../core/api/models';
import { RecipesApi } from '../../core/api/recipes.api';
import { TaxonomyApi } from '../../core/api/taxonomy.api';
import { apiErrorMessage } from '../../shared/errors';
import { DIFFICULTIES, DIFFICULTY_LABELS, missingIngredientsText, TIME_LIMITS } from '../../shared/labels';
import { RecipeCard } from '../../shared/recipe-card';

/** Ca pe server (MAX_FRIDGE_INGREDIENTS în recipes/schemas.ts). */
const MAX_INGREDIENTS = 30;

/** Starea tabului se ține în URL (/search?tab=frigider&ing=1,2,3), ca butonul Înapoi să nu piardă selecția. */
function readParams(params: ParamMap) {
  const ids = (params.get('ing') ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  const difficulty = params.get('difficulty') as Difficulty | null;
  const maxMinutes = Number(params.get('maxMinutes'));
  return {
    ids: [...new Set(ids)].slice(0, MAX_INGREDIENTS),
    difficulty: difficulty && DIFFICULTIES.includes(difficulty) ? difficulty : null,
    maxMinutes: TIME_LIMITS.some((t) => t.minutes === maxMinutes) ? maxMinutes : null,
  };
}

/** „Ce am în frigider” (U3, Scenariul 1): rețetele ordonate după câte ingrediente îți lipsesc. */
@Component({
  selector: 'app-fridge-search',
  imports: [
    ReactiveFormsModule, RecipeCard, MatAutocompleteModule, MatChipsModule, MatFormFieldModule, MatIconModule,
    MatInputModule, MatPaginatorModule, MatProgressSpinnerModule, MatSelectModule,
  ],
  template: `
    <mat-form-field class="full-width">
      <mat-label>Ce ai în frigider?</mat-label>
      <mat-icon matPrefix>kitchen</mat-icon>
      <input matInput [formControl]="query" [matAutocomplete]="auto" placeholder="ex. ouă, roșii, brânză" />
      <mat-autocomplete #auto="matAutocomplete" autoActiveFirstOption (optionSelected)="add($event)">
        @for (o of options(); track o.id) {
          <mat-option [value]="o">
            {{ o.name }}
            @if (o.isStaple) {
              <span class="muted">· de bază</span>
            }
          </mat-option>
        }
      </mat-autocomplete>
      @if (selected().length >= max) {
        <mat-hint>Poți alege cel mult {{ max }} de ingrediente</mat-hint>
      }
    </mat-form-field>

    @if (selected().length) {
      <mat-chip-set aria-label="Ingredientele alese">
        @for (i of selected(); track i.id) {
          <mat-chip (removed)="remove(i)">
            {{ i.name }}
            <button matChipRemove [attr.aria-label]="'Scoate ' + i.name">
              <mat-icon>cancel</mat-icon>
            </button>
          </mat-chip>
        }
      </mat-chip-set>
    }
    <p class="muted note">Sarea, piperul, uleiul și celelalte ingrediente de bază le considerăm deja în cămară.</p>

    <form [formGroup]="filters" class="filters">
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
    </form>

    @if (restoring() || results.isLoading()) {
      <mat-spinner diameter="40" />
    } @else if (!selected().length) {
      <p class="empty-state">Adaugă ce ai în frigider și îți arătăm ce poți găti.</p>
    } @else if (results.error(); as err) {
      <p class="empty-state error-text">{{ errorMessage(err) }}</p>
    } @else if (results.hasValue()) {
      @let res = results.value();
      <p class="muted">{{ res.total }} {{ res.total === 1 ? 'rețetă' : 'rețete' }}</p>
      <div class="recipe-grid">
        @for (r of res.items; track r.id) {
          <app-recipe-card [recipe]="r">
            <p class="missing" [class.complete]="r.missingCount === 0">
              <mat-icon inline aria-hidden="true">{{ r.missingCount === 0 ? 'check_circle' : 'shopping_basket' }}</mat-icon>
              {{ missingText(r) }}
            </p>
          </app-recipe-card>
        } @empty {
          <p class="empty-state">Nicio rețetă nu folosește ingredientele alese. Adaugă altele sau schimbă filtrele.</p>
        }
      </div>
      @if (res.total > res.pageSize) {
        <mat-paginator [length]="res.total" [pageSize]="res.pageSize" [pageIndex]="res.page - 1" [hidePageSize]="true" (page)="onPage($event)" />
      }
    }
  `,
  styles: `
    :host { display: block; padding-top: 16px; }
    .note { margin: 8px 0 16px; font: var(--mat-sys-body-small); }
    .filters { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; margin-bottom: 8px; }
    .missing { display: flex; gap: 6px; align-items: flex-start; margin: 8px 0 0; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    .missing mat-icon { flex: none; margin-top: 2px; }
    .missing.complete { color: var(--mat-sys-primary); font-weight: 700; }
  `,
})
export class FridgeSearch {
  private readonly recipesApi = inject(RecipesApi);
  private readonly taxonomy = inject(TaxonomyApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly max = MAX_INGREDIENTS;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly difficultyLabels = DIFFICULTY_LABELS;
  protected readonly timeLimits = TIME_LIMITS;
  protected readonly missingText = missingIngredientsText;
  protected readonly errorMessage = apiErrorMessage;

  private readonly initial = readParams(this.route.snapshot.queryParamMap);

  protected readonly query = new FormControl<Ingredient | string>('', { nonNullable: true });
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    difficulty: [this.initial.difficulty],
    maxMinutes: [this.initial.maxMinutes],
  });
  private readonly filterValues = toSignal(this.filters.valueChanges.pipe(map(() => this.filters.getRawValue())), {
    initialValue: this.filters.getRawValue(),
  });

  protected readonly selected = signal<Ingredient[]>([]);
  /** Cât timp aducem numele ingredientelor din URL */
  protected readonly restoring = signal(this.initial.ids.length > 0);
  private readonly page = signal(1);

  private readonly found = toSignal(
    this.query.valueChanges.pipe(
      filter((v): v is string => typeof v === 'string'),
      map((v) => v.trim()),
      debounceTime(200),
      distinctUntilChanged(),
      switchMap((q) => (q ? this.taxonomy.searchIngredients(q, 10).pipe(catchError(() => of([]))) : of([]))),
    ),
    { initialValue: [] },
  );
  protected readonly options = computed(() => {
    const chosen = new Set(this.selected().map((i) => i.id));
    return this.found().filter((o) => !chosen.has(o.id));
  });

  protected readonly results = rxResource({
    // Fără ingrediente nu apelăm API-ul (params undefined = resursă inactivă)
    params: () => {
      const ids = this.selected().map((i) => i.id);
      if (!ids.length) return undefined;
      const f = this.filterValues();
      return { ids, difficulty: f.difficulty ?? undefined, maxMinutes: f.maxMinutes ?? undefined, page: this.page(), pageSize: 12 };
    },
    stream: ({ params }) => this.recipesApi.byIngredients(params),
  });

  constructor() {
    const { ids } = this.initial;
    if (ids.length) {
      this.taxonomy
        .ingredientsByIds(ids)
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (items) => {
            const byId = new Map(items.map((i) => [i.id, i]));
            this.setSelected(ids.flatMap((id) => byId.get(id) ?? []), { syncUrl: false });
            this.restoring.set(false);
          },
          error: () => this.restoring.set(false),
        });
    }
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.page.set(1);
      this.syncUrl();
    });
  }

  protected add(e: MatAutocompleteSelectedEvent) {
    const ingredient = e.option.value as Ingredient;
    this.query.setValue('');
    if (this.selected().some((i) => i.id === ingredient.id)) return;
    this.setSelected([...this.selected(), ingredient]);
  }

  protected remove(ingredient: Ingredient) {
    this.setSelected(this.selected().filter((i) => i.id !== ingredient.id));
  }

  protected onPage(e: PageEvent) {
    this.page.set(e.pageIndex + 1);
  }

  private setSelected(list: Ingredient[], { syncUrl = true } = {}) {
    this.selected.set(list.slice(0, MAX_INGREDIENTS));
    this.page.set(1);
    if (list.length >= MAX_INGREDIENTS) this.query.disable();
    else this.query.enable();
    if (syncUrl) this.syncUrl();
  }

  /** replaceUrl: fiecare ingredient adăugat nu devine un pas separat în istoricul butonului Înapoi. */
  private syncUrl() {
    const f = this.filters.getRawValue();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        tab: 'frigider',
        ing: this.selected().map((i) => i.id).join(',') || null,
        difficulty: f.difficulty,
        maxMinutes: f.maxMinutes,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
