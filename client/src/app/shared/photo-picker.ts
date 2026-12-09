import { Component, computed, effect, input, model, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024; // ca în server (lib/upload.ts)

/**
 * O singură poză, cu previzualizare. Pe telefon, `accept="image/*"` oferă și camera.
 * Folosire: <app-photo-picker [(file)]="photo" label="Adaugă o poză" />
 */
@Component({
  selector: 'app-photo-picker',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (preview(); as src) {
      <div class="preview">
        <img [src]="src" alt="Previzualizarea pozei" />
        <button mat-icon-button type="button" class="remove" (click)="file.set(null)" aria-label="Scoate poza">
          <mat-icon>close</mat-icon>
        </button>
      </div>
    } @else {
      <button mat-stroked-button type="button" class="pick" (click)="picker.click()">
        <mat-icon>photo_camera</mat-icon> {{ label() }}
      </button>
    }
    <input #picker type="file" accept="image/*" (change)="onFile($event)" hidden />
    @if (error()) {
      <p class="error-text">{{ error() }}</p>
    }
  `,
  styles: `
    :host { display: block; }
    .pick { min-height: 48px; width: 100%; }
    .preview { position: relative; border-radius: 12px; overflow: hidden; background: var(--mat-sys-surface-container); }
    .preview img { display: block; width: 100%; max-height: 260px; object-fit: contain; }
    .remove { position: absolute; top: 4px; right: 4px; background: var(--mat-sys-surface); }
    .error-text { margin: 4px 0 0; font: var(--mat-sys-body-small); }
  `,
})
export class PhotoPicker {
  readonly file = model<File | null>(null);
  readonly label = input('Adaugă o poză');

  protected readonly error = signal('');
  protected readonly preview = computed(() => {
    const f = this.file();
    return f ? URL.createObjectURL(f) : null;
  });

  constructor() {
    // eliberează URL-ul previzualizării anterioare
    effect((onCleanup) => {
      const url = this.preview();
      onCleanup(() => url && URL.revokeObjectURL(url));
    });
  }

  protected onFile(event: Event) {
    const inputEl = event.target as HTMLInputElement;
    const f = inputEl.files?.[0];
    inputEl.value = ''; // aceeași poză poate fi aleasă din nou după „Scoate poza”
    if (!f) return;
    if (!ACCEPTED.includes(f.type)) return this.error.set('Alege o imagine JPEG, PNG sau WEBP');
    if (f.size > MAX_BYTES) return this.error.set('Imaginea depășește 5 MB');
    this.error.set('');
    this.file.set(f);
  }
}
