import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { AdminApi } from '../../core/api/admin.api';
import type { AdminUser } from '../../core/api/models';
import { suspensionFormError } from '../../shared/admin';
import { apiErrorMessage } from '../../shared/errors';
import { JUSTIFICATION_MAX, SUSPEND_DAYS } from '../../shared/moderation';

/** Suspendarea unui cont din panou (A1). Se închide cu contul actualizat. */
@Component({
  selector: 'app-suspend-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Suspendă contul</h2>
    <form mat-dialog-content id="suspend-form" [formGroup]="form" (ngSubmit)="submit()">
      <p class="subject"><strong>{{ user.displayName }}</strong> · &#64;{{ user.username }}</p>
      <p class="muted intro">Cât timp e suspendat, poate citi, dar nu poate publica sau modifica nimic.</p>
      <mat-form-field class="days">
        <mat-label>Câte zile ({{ days.min }}–{{ days.max }})</mat-label>
        <input matInput type="number" formControlName="days" [min]="days.min" [max]="days.max" step="1" inputmode="numeric" />
      </mat-form-field>
      <mat-form-field>
        <mat-label>Motivul</mat-label>
        <textarea matInput formControlName="reason" rows="3" [maxlength]="reasonMax"></textarea>
        <mat-hint>Rămâne în jurnal. Cel puțin 10 caractere.</mat-hint>
      </mat-form-field>
      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
    </form>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="busy()">Renunță</button>
      <button mat-flat-button type="submit" form="suspend-form" [disabled]="busy()">Suspendă</button>
    </mat-dialog-actions>
  `,
  styles: `
    .subject, .intro { margin-top: 0; overflow-wrap: anywhere; }
    mat-form-field { width: 100%; }
    .days { max-width: 200px; display: block; }
    .error-text { margin-top: 16px; }
    mat-dialog-actions button { min-height: 44px; }
  `,
})
export class SuspendDialog {
  private readonly api = inject(AdminApi);
  private readonly ref = inject<MatDialogRef<SuspendDialog, AdminUser>>(MatDialogRef);
  protected readonly user = inject<AdminUser>(MAT_DIALOG_DATA);

  protected readonly days = SUSPEND_DAYS;
  protected readonly reasonMax = JUSTIFICATION_MAX;
  protected readonly form = new FormGroup({
    days: new FormControl<number | null>(7),
    reason: new FormControl('', { nonNullable: true }),
  });
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected submit() {
    const { days, reason } = this.form.getRawValue();
    const invalid = suspensionFormError(days, reason);
    if (invalid) return this.error.set(invalid);
    this.error.set('');
    this.busy.set(true);
    this.api.suspend(this.user.id, days!, reason.trim()).subscribe({
      next: (user) => this.ref.close(user),
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
