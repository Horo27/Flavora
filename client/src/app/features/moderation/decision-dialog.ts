import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import type { DecisionResult, ModerationAction, QueueGroup } from '../../core/api/models';
import { ModerationApi } from '../../core/api/moderation.api';
import { apiErrorMessage } from '../../shared/errors';
import { countText, MODERATION_ACTION_LABELS, REPORT_KIND_LABELS } from '../../shared/labels';
import { allowedActions, decisionFormError, JUSTIFICATION_MAX, SUSPEND_DAYS } from '../../shared/moderation';

/** Decizia asupra unui grup de raportări (M2, M4). Se închide cu rezultatul de la server. */
@Component({
  selector: 'app-decision-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatRadioModule],
  template: `
    <h2 mat-dialog-title>Decizie: {{ kind }}</h2>
    <form mat-dialog-content id="decision-form" [formGroup]="form" (ngSubmit)="submit()">
      @if (group.target; as t) {
        <p class="subject"><strong>{{ t.preview.title }}</strong> · {{ t.preview.author.displayName }}</p>
      }
      <p class="muted intro">
        Decizia închide {{ reportsText }} pe acest conținut. Raportorii și autorul primesc o notificare cu decizia și justificarea.
      </p>
      <mat-radio-group formControlName="action" aria-label="Decizia" class="actions">
        @for (a of actions; track a) {
          <mat-radio-button [value]="a">
            <span class="label">{{ labels[a].label }}</span>
            <span class="hint">{{ labels[a].hint }}</span>
          </mat-radio-button>
        }
      </mat-radio-group>
      @if (action() === 'SUSPEND_USER') {
        <mat-form-field class="days">
          <mat-label>Câte zile ({{ days.min }}–{{ days.max }})</mat-label>
          <input matInput type="number" formControlName="suspendDays" [min]="days.min" [max]="days.max" step="1" inputmode="numeric" />
        </mat-form-field>
      }
      <mat-form-field>
        <mat-label>Justificare</mat-label>
        <textarea matInput formControlName="justification" rows="3" [maxlength]="justificationMax"></textarea>
        <mat-hint>O văd raportorii și autorul. Cel puțin 10 caractere.</mat-hint>
      </mat-form-field>
      @if (error()) {
        <p class="error-text" role="alert">{{ error() }}</p>
      }
    </form>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="busy()">Renunță</button>
      <button mat-flat-button type="submit" form="decision-form" [disabled]="busy()">Salvează decizia</button>
    </mat-dialog-actions>
  `,
  styles: `
    .subject { margin-top: 0; overflow-wrap: anywhere; }
    .intro { margin-top: 0; }
    .actions { display: flex; flex-direction: column; gap: 4px; margin-bottom: 16px; }
    .actions mat-radio-button { min-height: 44px; }
    .label { display: block; }
    .hint { display: block; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    mat-form-field { width: 100%; }
    .days { max-width: 200px; }
    .error-text { margin-top: 16px; }
    mat-dialog-actions button { min-height: 44px; }
  `,
})
export class DecisionDialog {
  private readonly api = inject(ModerationApi);
  private readonly ref = inject<MatDialogRef<DecisionDialog, DecisionResult>>(MatDialogRef);
  protected readonly group = inject<QueueGroup>(MAT_DIALOG_DATA);

  protected readonly kind = REPORT_KIND_LABELS[this.group.targetType];
  protected readonly reportsText = this.group.reportsCount === 1 ? 'raportarea' : `toate cele ${countText(this.group.reportsCount, 'raportare', 'raportări')}`;
  protected readonly actions = allowedActions(this.group.targetType, this.group.target !== null);
  protected readonly labels = MODERATION_ACTION_LABELS;
  protected readonly days = SUSPEND_DAYS;
  protected readonly justificationMax = JUSTIFICATION_MAX;

  protected readonly form = new FormGroup({
    action: new FormControl<ModerationAction | null>(null),
    justification: new FormControl('', { nonNullable: true }),
    suspendDays: new FormControl<number | null>(null),
  });
  protected readonly action = toSignal(this.form.controls.action.valueChanges, { initialValue: null });
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected submit() {
    const { action, justification, suspendDays } = this.form.getRawValue();
    const invalid = decisionFormError(action, justification, suspendDays);
    if (invalid) return this.error.set(invalid);
    this.error.set('');
    this.busy.set(true);
    this.api
      .decide(this.group.reportId, {
        action: action!,
        justification: justification.trim(),
        suspendDays: action === 'SUSPEND_USER' ? suspendDays! : undefined,
      })
      .subscribe({
        next: (result) => this.ref.close(result),
        error: (err) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(err));
        },
      });
  }
}
