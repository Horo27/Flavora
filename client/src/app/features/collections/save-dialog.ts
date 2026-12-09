import { Component, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { map, switchMap } from 'rxjs';
import { CollectionsApi } from '../../core/api/collections.api';
import type { CollectionSummary } from '../../core/api/models';
import { apiErrorMessage } from '../../shared/errors';
import { countText } from '../../shared/labels';
import { COLLECTION_NAME_MAX, collectionNameError } from './collection-name';

export interface SaveDialogData {
  recipeId: string;
  recipeTitle: string;
}

/**
 * „Salvează” (U7): colecțiile tale, bifate cele care conțin deja rețeta. O bifă salvează sau scoate
 * rețeta imediat; „Creează” face o colecție nouă și salvează rețeta în ea.
 */
@Component({
  selector: 'app-save-dialog',
  imports: [
    ReactiveFormsModule, MatDialogModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule,
    MatIconModule, MatProgressSpinnerModule,
  ],
  template: `
    <h2 mat-dialog-title>Salvează „{{ data.recipeTitle }}”</h2>
    <mat-dialog-content>
      @if (collections.error()) {
        <p class="error-text">Nu am putut încărca colecțiile. Încearcă din nou.</p>
      } @else if (!collections.hasValue()) {
        <mat-spinner diameter="32" />
      } @else {
        <ul class="list">
          @for (c of collections.value(); track c.id) {
            <li>
              <mat-checkbox [checked]="checked().has(c.id)" [disabled]="pending().has(c.id)" (change)="toggle(c, $event.checked)">
                {{ c.name }} <span class="muted">· {{ recipesText(c) }}</span>
              </mat-checkbox>
            </li>
          } @empty {
            <p class="muted">Nu ai încă nicio colecție. Creează prima mai jos.</p>
          }
        </ul>
      }

      <form class="new" [formGroup]="form" (ngSubmit)="createAndSave()">
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Colecție nouă</mat-label>
          <input matInput formControlName="name" [maxlength]="nameMax" placeholder="Ex.: Deserturi" />
        </mat-form-field>
        <button mat-stroked-button type="submit" [disabled]="creating()"><mat-icon>add</mat-icon> Creează</button>
      </form>
      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button mat-dialog-close>Gata</button>
    </mat-dialog-actions>
  `,
  styles: `
    .list { list-style: none; margin: 0 0 16px; padding: 0; }
    .list li { min-height: 44px; display: flex; align-items: center; }
    .new { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .new mat-form-field { flex: 1 1 200px; }
    .new button, mat-dialog-actions button { min-height: 44px; }
  `,
})
export class SaveDialog {
  private readonly api = inject(CollectionsApi);
  protected readonly data = inject<SaveDialogData>(MAT_DIALOG_DATA);

  protected readonly nameMax = COLLECTION_NAME_MAX;
  protected readonly name = new FormControl('', { nonNullable: true });
  /** [formGroup] e necesar ca (ngSubmit) să funcționeze; altfel browserul trimite formularul și reîncarcă pagina */
  protected readonly form = new FormGroup({ name: this.name });
  protected readonly error = signal('');
  protected readonly creating = signal(false);
  /** colecțiile la care o cerere e în curs */
  protected readonly pending = signal(new Set<string>());

  protected readonly collections = rxResource({
    params: () => this.data.recipeId,
    stream: ({ params }) => this.api.list(params).pipe(map((res) => res.items)),
  });

  /** Colecțiile care conțin rețeta: pornesc de la server și se schimbă imediat la bifare. */
  protected readonly checked = linkedSignal(
    () => new Set((this.collections.hasValue() ? this.collections.value() : []).filter((c) => c.containsRecipe).map((c) => c.id)),
  );

  /** Numărul de rețete, ajustat cu bifele schimbate în dialog. */
  protected recipesText(c: CollectionSummary) {
    const n = c.recipesCount - (c.containsRecipe ? 1 : 0) + (this.checked().has(c.id) ? 1 : 0);
    return countText(n, 'rețetă', 'rețete');
  }

  protected toggle(c: CollectionSummary, save: boolean) {
    this.error.set('');
    this.setChecked(c.id, save);
    this.pending.update((s) => new Set(s).add(c.id));
    const request = save ? this.api.addRecipe(c.id, this.data.recipeId) : this.api.removeRecipe(c.id, this.data.recipeId);
    request.subscribe({
      next: () => this.donePending(c.id),
      error: (err) => {
        this.donePending(c.id);
        this.setChecked(c.id, !save);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  protected createAndSave() {
    const name = this.name.value.trim();
    const invalid = collectionNameError(name);
    if (invalid) return this.error.set(invalid);
    this.error.set('');
    this.creating.set(true);
    this.api
      .create(name)
      .pipe(switchMap(({ collection }) => this.api.addRecipe(collection.id, this.data.recipeId)))
      .subscribe({
        next: () => {
          this.creating.set(false);
          this.form.reset();
          this.collections.reload();
        },
        error: (err) => {
          this.creating.set(false);
          this.error.set(apiErrorMessage(err));
          this.collections.reload(); // colecția poate fi fost creată chiar dacă salvarea a eșuat
        },
      });
  }

  private setChecked(id: string, on: boolean) {
    this.checked.update((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  private donePending(id: string) {
    this.pending.update((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }
}
