import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { concatMap, firstValueFrom, from, lastValueFrom, toArray } from 'rxjs';
import type { Difficulty, RecipeDetail, RecipeInput, Unit, Visibility } from '../../core/api/models';
import { RecipesApi } from '../../core/api/recipes.api';
import { TaxonomyApi } from '../../core/api/taxonomy.api';
import { apiErrorMessage } from '../../shared/errors';
import { DIFFICULTY_LABELS, UNIT_LABELS, UNITS, UNITS_WITHOUT_QUANTITY, VISIBILITY_LABELS } from '../../shared/labels';
import { catalogIngredient, IngredientField, type IngredientValue } from './ingredient-field';

const MAX_IMAGES = 6;

/** Publicarea și editarea unei rețete (U2). Aceeași pagină pentru /recipes/new și /recipes/:id/edit. */
@Component({
  selector: 'app-recipe-form-page',
  imports: [
    ReactiveFormsModule, IngredientField, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatButtonModule, MatButtonToggleModule, MatIconModule, MatProgressSpinnerModule,
  ],
  templateUrl: './recipe-form-page.html',
  styleUrl: './recipe-form-page.scss',
})
export class RecipeFormPage implements OnInit {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(RecipesApi);
  private readonly taxonomy = inject(TaxonomyApi);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  /** prezent doar la editare (/recipes/:id/edit) */
  readonly id = input<string>();
  protected readonly isEdit = computed(() => !!this.id());

  protected readonly categories = toSignal(this.taxonomy.categories$, { initialValue: [] });
  protected readonly techniques = toSignal(this.taxonomy.techniques$, { initialValue: [] });
  protected readonly units = UNITS;
  protected readonly unitLabels = UNIT_LABELS;
  protected readonly difficultyLabels = DIFFICULTY_LABELS;
  protected readonly visibilityLabels = VISIBILITY_LABELS;
  protected readonly difficulties: Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];
  protected readonly visibilities: Visibility[] = ['PUBLIC', 'UNLISTED', 'PRIVATE'];

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly existingImages = signal<RecipeDetail['images']>([]);
  protected readonly pendingFiles = signal<{ file: File; preview: string }[]>([]);
  protected readonly imageCount = computed(() => this.existingImages().length + this.pendingFiles().length);

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    description: [''],
    categoryId: [null as number | null, Validators.required],
    servings: [2, [Validators.required, Validators.min(1), Validators.max(50)]],
    prepMinutes: [30, [Validators.required, Validators.min(1), Validators.max(1440)]],
    difficulty: ['EASY' as Difficulty, Validators.required],
    visibility: ['PUBLIC' as Visibility, Validators.required],
    techniqueIds: [[] as number[]],
    ingredients: this.fb.array([this.ingredientRow()]),
    steps: this.fb.array([this.stepControl()]),
  });

  get ingredients() {
    return this.form.controls.ingredients;
  }
  get steps() {
    return this.form.controls.steps as FormArray<FormControl<string>>;
  }

  ngOnInit() {
    const id = this.id();
    if (id) void this.loadForEdit(id);
  }

  protected ingredientRow(v?: { ingredient: IngredientValue; quantity: number | null; unit: Unit; note: string }) {
    return this.fb.group({
      ingredient: new FormControl<IngredientValue>(v?.ingredient ?? null, [catalogIngredient]),
      quantity: [v?.quantity ?? (null as number | null), [Validators.min(0)]],
      unit: [v?.unit ?? ('G' as Unit), Validators.required],
      note: [v?.note ?? '', Validators.maxLength(100)],
    });
  }

  protected stepControl(text = '') {
    return this.fb.control(text, [Validators.required, Validators.minLength(3), Validators.maxLength(2000)]);
  }

  protected needsQuantity(unit: Unit) {
    return !UNITS_WITHOUT_QUANTITY.includes(unit);
  }

  protected addIngredient() {
    this.ingredients.push(this.ingredientRow());
  }
  protected addStep() {
    this.steps.push(this.stepControl());
  }
  protected move<T>(arr: FormArray, index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= arr.length) return;
    const ctrl = arr.at(index);
    arr.removeAt(index);
    arr.insert(target, ctrl);
  }

  protected onFiles(event: Event) {
    const inputEl = event.target as HTMLInputElement;
    const files = Array.from(inputEl.files ?? []);
    const room = MAX_IMAGES - this.imageCount();
    const accepted = files.filter((f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && f.size <= 5 * 1024 * 1024);
    if (accepted.length < files.length) this.snack.open('Doar imagini JPEG, PNG sau WEBP, de cel mult 5 MB', 'OK', { duration: 4000 });
    this.pendingFiles.update((list) => [
      ...list,
      ...accepted.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file) })),
    ]);
    inputEl.value = '';
  }

  protected removePending(index: number) {
    this.pendingFiles.update((list) => {
      URL.revokeObjectURL(list[index].preview);
      return list.filter((_, i) => i !== index);
    });
  }

  protected removeExisting(imageId: string) {
    const id = this.id();
    if (!id || !confirm('Ștergi fotografia?')) return;
    this.api.deleteImage(id, imageId).subscribe({
      next: () => this.existingImages.update((list) => list.filter((i) => i.id !== imageId)),
      error: (err) => this.snack.open(apiErrorMessage(err), 'OK'),
    });
  }

  protected async save() {
    this.form.markAllAsTouched();
    const missingQty = this.ingredients.controls.some(
      (g) => this.needsQuantity(g.controls.unit.value) && g.controls.quantity.value == null,
    );
    if (this.form.invalid || missingQty) {
      this.error.set(missingQty ? 'Completează cantitatea pentru fiecare ingredient' : 'Verifică câmpurile marcate cu roșu');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const input = this.toInput();
      const id = this.id();
      const { recipe } = await firstValueFrom(id ? this.api.update(id, input) : this.api.create(input));
      // fotografiile se încarcă după ce rețeta există, una câte una
      if (this.pendingFiles().length) {
        await lastValueFrom(
          from(this.pendingFiles()).pipe(
            concatMap((p) => this.api.uploadImage(recipe.id, p.file)),
            toArray(),
          ),
        );
      }
      this.snack.open(id ? 'Rețeta a fost actualizată' : 'Rețeta a fost publicată', undefined, { duration: 2500 });
      void this.router.navigate(['/recipes', recipe.id]);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  private toInput(): RecipeInput {
    const v = this.form.getRawValue();
    return {
      title: v.title.trim(),
      description: v.description.trim() || null,
      categoryId: v.categoryId!,
      servings: v.servings,
      prepMinutes: v.prepMinutes,
      difficulty: v.difficulty,
      visibility: v.visibility,
      techniqueIds: v.techniqueIds,
      ingredients: v.ingredients.map((i) => ({
        ingredientId: (i.ingredient as { id: number }).id,
        quantity: this.needsQuantity(i.unit) ? i.quantity : null,
        unit: i.unit,
        note: i.note.trim() || undefined,
      })),
      steps: v.steps.map((s) => s.trim()),
    };
  }

  private async loadForEdit(id: string) {
    this.loading.set(true);
    try {
      const { recipe } = await firstValueFrom(this.api.get(id));
      if (!recipe.isAuthor) {
        void this.router.navigate(['/recipes', id]);
        return;
      }
      this.form.patchValue({
        title: recipe.title,
        description: recipe.description ?? '',
        categoryId: recipe.category.id,
        servings: recipe.servings,
        prepMinutes: recipe.prepMinutes,
        difficulty: recipe.difficulty,
        visibility: recipe.visibility,
        techniqueIds: recipe.techniques.map((t) => t.id),
      });
      this.ingredients.clear();
      for (const i of recipe.ingredients) {
        this.ingredients.push(
          this.ingredientRow({
            ingredient: { id: i.ingredientId, name: i.name, slug: '', isStaple: i.isStaple },
            quantity: i.quantity,
            unit: i.unit,
            note: i.note ?? '',
          }),
        );
      }
      this.steps.clear();
      for (const s of recipe.steps) this.steps.push(this.stepControl(s.text));
      this.existingImages.set(recipe.images);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'Nu am putut încărca rețeta'));
    } finally {
      this.loading.set(false);
    }
  }
}
