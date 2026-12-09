import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import type { ReportReason, ReportTarget } from '../core/api/models';
import { ReportsApi } from '../core/api/reports.api';
import { apiErrorMessage } from './errors';
import { REPORT_REASON_LABELS, REPORT_REASONS, REPORT_TARGET_LABELS } from './labels';
import { REPORT_DETAILS_MAX, reportFormError } from './reports';

export interface ReportDialogData {
  targetType: ReportTarget;
  targetId: string;
  /** token-ul rețetelor „doar cu link”, ca serverul să știe că raportorul vede conținutul */
  share?: string;
}

/** Dialogul comun „Raportează” (U16). Se închide cu `true` după trimitere. */
@Component({
  selector: 'app-report-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatRadioModule],
  template: `
    <h2 mat-dialog-title>Raportează {{ targetLabel }}</h2>
    <form mat-dialog-content id="report-form" [formGroup]="form" (ngSubmit)="submit()">
      <p class="muted intro">Raportarea ajunge la moderatori. Cel raportat nu află cine a trimis-o.</p>
      <mat-radio-group formControlName="reason" aria-label="Motivul raportării" class="reasons">
        @for (r of reasons; track r) {
          <mat-radio-button [value]="r">
            <span class="label">{{ labels[r].label }}</span>
            <span class="hint">{{ labels[r].hint }}</span>
          </mat-radio-button>
        }
      </mat-radio-group>
      <mat-form-field>
        <mat-label>{{ reason() === 'OTHER' ? 'Ce problemă ai observat?' : 'Detalii (opțional)' }}</mat-label>
        <textarea matInput formControlName="details" rows="3" [maxlength]="detailsMax"></textarea>
      </mat-form-field>
      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
    </form>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="busy()">Renunță</button>
      <button mat-flat-button type="submit" form="report-form" [disabled]="busy()">Trimite raportarea</button>
    </mat-dialog-actions>
  `,
  styles: `
    .intro { margin-top: 0; }
    .reasons { display: flex; flex-direction: column; gap: 4px; margin-bottom: 16px; }
    .reasons mat-radio-button { min-height: 44px; }
    .label { display: block; }
    .hint { display: block; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    mat-form-field { width: 100%; }
    mat-dialog-actions button { min-height: 44px; }
  `,
})
export class ReportDialog {
  private readonly api = inject(ReportsApi);
  private readonly ref = inject<MatDialogRef<ReportDialog, boolean>>(MatDialogRef);
  private readonly data = inject<ReportDialogData>(MAT_DIALOG_DATA);

  protected readonly targetLabel = REPORT_TARGET_LABELS[this.data.targetType];
  protected readonly reasons = REPORT_REASONS;
  protected readonly labels = REPORT_REASON_LABELS;
  protected readonly detailsMax = REPORT_DETAILS_MAX;

  protected readonly form = new FormGroup({
    reason: new FormControl<ReportReason | null>(null),
    details: new FormControl('', { nonNullable: true }),
  });
  protected readonly reason = toSignal(this.form.controls.reason.valueChanges, { initialValue: null });
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected submit() {
    const { reason, details } = this.form.getRawValue();
    const invalid = reportFormError(reason, details);
    if (invalid) return this.error.set(invalid);
    this.error.set('');
    this.busy.set(true);
    const text = details.trim();
    this.api
      .create({ targetType: this.data.targetType, targetId: this.data.targetId, reason: reason!, details: text || undefined, share: this.data.share })
      .subscribe({
        next: () => this.ref.close(true),
        error: (err) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(err));
        },
      });
  }
}
