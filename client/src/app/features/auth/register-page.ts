import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';

const MIN_AGE = 16; // GDPR art. 8 (România)

function minAge(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) return null;
  const birth = new Date(control.value);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age >= MIN_AGE ? null : { minAge: true };
}

@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatCheckboxModule],
  template: `
    <div class="page-narrow">
      <h1>Cont nou</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
        <mat-form-field>
          <mat-label>Nume afișat</mat-label>
          <input matInput formControlName="displayName" autocomplete="name" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Nume de utilizator</mat-label>
          <input matInput formControlName="username" autocomplete="username" />
          <mat-hint>Litere, cifre, „_” și „.”</mat-hint>
          @if (form.controls.username.hasError('pattern')) {
            <mat-error>Doar litere, cifre, „_” și „.”</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>E-mail</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Data nașterii</mat-label>
          <input matInput type="date" formControlName="birthDate" />
          @if (form.controls.birthDate.hasError('minAge')) {
            <mat-error>Trebuie să ai cel puțin 16 ani</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Parolă</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          <mat-hint>Minimum 8 caractere, cu cel puțin o literă și o cifră</mat-hint>
        </mat-form-field>
        <mat-checkbox formControlName="gdprConsent">
          Sunt de acord cu prelucrarea datelor personale (nume, e-mail, fotografii) pentru folosirea Flavora.
          Îmi pot șterge oricând contul și datele din Setări.
        </mat-checkbox>
        @if (error()) {
          <p class="error-text" role="alert">{{ error() }}</p>
        }
        <button mat-flat-button type="submit" [disabled]="form.invalid || loading()">Creează contul</button>
      </form>
      <p class="muted">Ai deja cont? <a routerLink="/login">Intră</a></p>
    </div>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30), Validators.pattern(/^[a-zA-Z0-9_.]+$/)]],
    email: ['', [Validators.required, Validators.email]],
    birthDate: ['', [Validators.required, minAge]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[a-zA-Z])(?=.*\d).+$/)]],
    gdprConsent: [false, Validators.requiredTrue],
  });

  protected submit() {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    this.auth.register({ ...v, gdprConsent: true }).subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: (err) => {
        this.error.set(apiErrorMessage(err));
        this.loading.set(false);
      },
    });
  }
}
