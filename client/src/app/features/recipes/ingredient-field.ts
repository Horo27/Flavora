import { Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs';
import type { Ingredient } from '../../core/api/models';
import { TaxonomyApi } from '../../core/api/taxonomy.api';

export type IngredientValue = Ingredient | string | null;

/** Valid doar dacă s-a ales un ingredient din catalog (nu text liber). */
export function catalogIngredient(control: AbstractControl<IngredientValue>): ValidationErrors | null {
  const v = control.value;
  return v && typeof v === 'object' && 'id' in v ? null : { catalogIngredient: true };
}

/** Câmp cu autocomplete pe catalogul de ingrediente (caută și fără diacritice). */
@Component({
  selector: 'app-ingredient-field',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatAutocompleteModule],
  template: `
    <mat-form-field class="full-width">
      <mat-label>Ingredient</mat-label>
      <input matInput [formControl]="control()" [matAutocomplete]="auto" />
      <mat-autocomplete #auto="matAutocomplete" [displayWith]="display" autoActiveFirstOption>
        @for (o of options(); track o.id) {
          <mat-option [value]="o">{{ o.name }}</mat-option>
        }
      </mat-autocomplete>
      @if (control().hasError('catalogIngredient') && control().touched) {
        <mat-error>Alege un ingredient din listă</mat-error>
      }
    </mat-form-field>
  `,
})
export class IngredientField implements OnInit {
  readonly control = input.required<FormControl<IngredientValue>>();

  private readonly taxonomy = inject(TaxonomyApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly options = signal<Ingredient[]>([]);
  protected readonly display = (v: IngredientValue) => (v && typeof v === 'object' ? v.name : (v ?? ''));

  ngOnInit() {
    this.control()
      .valueChanges.pipe(
        filter((v): v is string => typeof v === 'string'),
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((q) => this.taxonomy.searchIngredients(q, 10)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.options.set(items));
  }
}
