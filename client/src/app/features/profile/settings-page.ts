import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { UsersApi } from '../../core/api/users.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';

/** Setările contului (U1): profil, avatar, parolă și ștergerea contului (GDPR). */
@Component({
  selector: 'app-settings-page',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  template: `
    <div class="page-narrow">
      <h1>Setări cont</h1>

      <h2>Profil</h2>
      <div class="row avatar-row">
        @if (auth.user()?.avatarUrl) {
          <img class="avatar" [src]="auth.user()!.avatarUrl" alt="" />
        }
        <label mat-stroked-button class="upload">
          <mat-icon>photo_camera</mat-icon> Schimbă fotografia
          <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onAvatar($event)" hidden />
        </label>
      </div>
      <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" class="stack">
        <mat-form-field>
          <mat-label>Nume afișat</mat-label>
          <input matInput formControlName="displayName" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Nume de utilizator</mat-label>
          <input matInput formControlName="username" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Despre mine</mat-label>
          <textarea matInput formControlName="bio" rows="3" maxlength="500"></textarea>
        </mat-form-field>
        <button mat-flat-button type="submit" [disabled]="profileForm.invalid || profileForm.pristine">Salvează profilul</button>
      </form>

      <h2>Parolă</h2>
      <form [formGroup]="passwordForm" (ngSubmit)="changePassword()" class="stack">
        <mat-form-field>
          <mat-label>Parola curentă</mat-label>
          <input matInput type="password" formControlName="currentPassword" autocomplete="current-password" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Parola nouă</mat-label>
          <input matInput type="password" formControlName="newPassword" autocomplete="new-password" />
          <mat-hint>Minimum 8 caractere, cu o literă și o cifră</mat-hint>
        </mat-form-field>
        <button mat-stroked-button type="submit" [disabled]="passwordForm.invalid">Schimbă parola</button>
      </form>

      <h2 class="error-text">Ștergerea contului</h2>
      <p class="muted">
        Datele tale personale, rețetele private, fotografiile din „Am gătit-o” și din cererile de ajutor, comentariile, aprecierile,
        colecțiile și punctele se șterg definitiv. Acțiunea nu poate fi anulată.
      </p>
      <p class="muted">
        Rețetele publice și cele „doar cu link” rămân pe Flavora, fără numele tău (autor: „Cont șters”), ca să nu dispară ce au gătit
        alții după ele. Dacă vrei să dispară și ele, șterge-le înainte.
      </p>
      <form [formGroup]="deleteForm" (ngSubmit)="deleteAccount()" class="stack">
        <mat-form-field>
          <mat-label>Confirmă cu parola</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="current-password" />
        </mat-form-field>
        <button mat-flat-button class="danger" type="submit" [disabled]="deleteForm.invalid">Șterge contul definitiv</button>
      </form>
    </div>
  `,
  styles: `
    .avatar { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; }
    .avatar-row { margin-bottom: 16px; }
    .upload { cursor: pointer; }
    .danger { background: var(--mat-sys-error); color: var(--mat-sys-on-error); }
  `,
})
export class SettingsPage {
  protected readonly auth = inject(AuthService);
  private readonly users = inject(UsersApi);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly profileForm = this.fb.group({
    displayName: [this.auth.user()?.displayName ?? '', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
    username: [this.auth.user()?.username ?? '', [Validators.required, Validators.minLength(3), Validators.pattern(/^[a-zA-Z0-9_.]+$/)]],
    bio: [this.auth.user()?.bio ?? '', Validators.maxLength(500)],
  });
  protected readonly passwordForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[a-zA-Z])(?=.*\d).+$/)]],
  });
  protected readonly deleteForm = this.fb.group({ password: ['', Validators.required] });
  protected readonly busy = signal(false);

  private toast(message: string) {
    this.snack.open(message, undefined, { duration: 3000 });
  }

  protected saveProfile() {
    const v = this.profileForm.getRawValue();
    this.users.updateMe({ ...v, bio: v.bio.trim() || null }).subscribe({
      next: ({ user }) => {
        this.auth.setUser(user);
        this.profileForm.markAsPristine();
        this.toast('Profilul a fost salvat');
      },
      error: (err) => this.toast(apiErrorMessage(err)),
    });
  }

  protected onAvatar(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.users.uploadAvatar(file).subscribe({
      next: ({ user }) => {
        this.auth.setUser(user);
        this.toast('Fotografia a fost actualizată');
      },
      error: (err) => this.toast(apiErrorMessage(err)),
    });
  }

  protected changePassword() {
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.users.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.passwordForm.reset();
        this.toast('Parola a fost schimbată. Celelalte sesiuni au fost închise.');
      },
      error: (err) => this.toast(apiErrorMessage(err)),
    });
  }

  protected deleteAccount() {
    if (!confirm('Ești sigur? Contul tău va fi șters definitiv. Rețetele publice rămân, fără numele tău.')) return;
    this.users.deleteMe(this.deleteForm.getRawValue().password).subscribe({
      next: () => {
        this.auth.clear();
        this.toast('Contul a fost șters');
        void this.router.navigateByUrl('/');
      },
      error: (err) => this.toast(apiErrorMessage(err)),
    });
  }
}
