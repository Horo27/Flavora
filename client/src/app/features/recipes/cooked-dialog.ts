import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CookingApi } from '../../core/api/cooking.api';
import type { CookOutcome, CookResult } from '../../core/api/models';
import { apiErrorMessage } from '../../shared/errors';
import { COOK_NOTE_MAX, cookFormError } from '../../shared/gamification';
import { PhotoPicker } from '../../shared/photo-picker';

export interface CookedDialogData {
  recipeId: string;
  recipeTitle: string;
}

export type CookedDialogResult = CookResult & { outcome: CookOutcome };

/**
 * „Am gătit-o” (U9): alegi dacă ți-a ieșit, încarci o poză și scrii o notă.
 * Se închide cu răspunsul serverului; pagina rețetei afișează recompensa sau deschide tabul Ajutor.
 */
@Component({
  selector: 'app-cooked-dialog',
  imports: [
    ReactiveFormsModule, MatDialogModule, MatButtonModule, MatButtonToggleModule, MatFormFieldModule,
    MatInputModule, MatIconModule, MatProgressSpinnerModule, PhotoPicker,
  ],
  template: `
    <h2 mat-dialog-title>Am gătit „{{ data.recipeTitle }}”</h2>
    <form mat-dialog-content [formGroup]="form" (ngSubmit)="submit()" id="cooked-form" class="cooked-form">
      <mat-button-toggle-group formControlName="outcome" aria-label="Cum a ieșit" class="outcome">
        <mat-button-toggle value="SUCCESS"><mat-icon>sentiment_satisfied</mat-icon> Mi-a ieșit</mat-button-toggle>
        <mat-button-toggle value="FAILED"><mat-icon>sentiment_dissatisfied</mat-icon> Nu a ieșit</mat-button-toggle>
      </mat-button-toggle-group>

      @if (failed()) {
        <p class="muted hint">Spune ce nu a ieșit: cererea ta apare în tabul Ajutor, iar comunitatea îți poate răspunde.</p>
      }

      <app-photo-picker [(file)]="photo" [label]="failed() ? 'Adaugă o poză (opțional)' : 'Adaugă o poză cu ce ai gătit'" />

      <mat-form-field>
        <mat-label>{{ failed() ? 'Ce nu a ieșit?' : 'Notă (opțional)' }}</mat-label>
        <textarea
          matInput
          formControlName="note"
          rows="3"
          [maxlength]="noteMax"
          [placeholder]="failed() ? 'Ex.: smântâna s-a brânzit când am pus-o în ciorbă' : 'Ex.: am pus mai puțină sare'"
        ></textarea>
        <mat-hint align="end">{{ noteLength() }} / {{ noteMax }}</mat-hint>
      </mat-form-field>

      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
    </form>
    <div mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close [disabled]="busy()">Renunță</button>
      <button mat-flat-button type="submit" form="cooked-form" [disabled]="busy()">
        @if (busy()) {
          <mat-spinner diameter="20" />
        } @else {
          {{ failed() ? 'Cere ajutor' : 'Trimite' }}
        }
      </button>
    </div>
  `,
  styles: `
    /* mat-dialog-content impune display: block, care anula clasa globală .stack */
    form.cooked-form { display: flex; flex-direction: column; gap: 12px; }
    .cooked-form mat-form-field { width: 100%; }
    .outcome { width: 100%; }
    .outcome mat-button-toggle { flex: 1; }
    .outcome mat-icon { vertical-align: middle; margin-right: 4px; }
    .hint { margin: 0; }
    [mat-dialog-actions] button { min-height: 44px; } /* ținte de atingere pe telefon (Q2) */
  `,
})
export class CookedDialog {
  protected readonly data = inject<CookedDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<CookedDialog, CookedDialogResult>>(MatDialogRef);
  private readonly api = inject(CookingApi);

  protected readonly noteMax = COOK_NOTE_MAX;
  protected readonly form = inject(NonNullableFormBuilder).group({
    outcome: 'SUCCESS' as CookOutcome,
    note: '',
  });
  protected readonly photo = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly failed = computed(() => this.value().outcome === 'FAILED');
  protected readonly noteLength = computed(() => this.value().note?.length ?? 0);

  protected submit() {
    const { outcome, note } = this.form.getRawValue();
    const problem = cookFormError(outcome, !!this.photo(), note);
    this.error.set(problem ?? '');
    if (problem) return;

    this.busy.set(true);
    this.ref.disableClose = true;
    this.api.cook(this.data.recipeId, { outcome, note: note.trim(), image: this.photo() }).subscribe({
      next: (result) => this.ref.close({ ...result, outcome }),
      error: (err) => {
        this.error.set(apiErrorMessage(err));
        this.busy.set(false);
        this.ref.disableClose = false;
      },
    });
  }
}
