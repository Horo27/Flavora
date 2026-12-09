import { Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CollectionsApi } from '../../core/api/collections.api';
import { apiErrorMessage } from '../../shared/errors';
import { countText } from '../../shared/labels';
import { COLLECTION_NAME_MAX, collectionNameError } from './collection-name';

/** Tabul „Colecții” din profilul propriu (U7): colecțiile tale, cele mai noi primele, și „Colecție nouă”. */
@Component({
  selector: 'app-collections-tab',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <form class="new" [formGroup]="form" (ngSubmit)="create()">
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Colecție nouă</mat-label>
        <input matInput formControlName="name" [maxlength]="nameMax" placeholder="Ex.: Deserturi" />
      </mat-form-field>
      <button mat-stroked-button type="submit" [disabled]="busy()"><mat-icon>add</mat-icon> Creează</button>
    </form>
    @if (error()) {
      <p class="error-text" role="alert">{{ error() }}</p>
    }

    @if (collections.error()) {
      <p class="error-text">Nu am putut încărca colecțiile. Încearcă din nou.</p>
    } @else if (!collections.hasValue()) {
      <mat-spinner diameter="32" />
    } @else {
      <div class="grid">
        @for (c of collections.value(); track c.id) {
          <a class="collection" [routerLink]="['/colectii', c.id]">
            <div class="cover">
              @if (c.coverUrl) {
                <img [src]="c.coverUrl" alt="" loading="lazy" />
              } @else {
                <mat-icon aria-hidden="true">bookmarks</mat-icon>
              }
            </div>
            <div class="body">
              <h3>{{ c.name }}</h3>
              <p class="muted">{{ count(c.recipesCount, 'rețetă', 'rețete') }}</p>
            </div>
          </a>
        } @empty {
          <p class="empty-state">Nu ai încă nicio colecție. Pe pagina unei rețete, apasă „Salvează”.</p>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; padding-top: 16px; }
    .new { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; max-width: 520px; margin-bottom: 16px; }
    .new mat-form-field { flex: 1 1 200px; }
    .new button { min-height: 44px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
    .collection { display: block; border-radius: 16px; overflow: hidden; background: var(--mat-sys-surface-container-low); color: inherit; text-decoration: none; }
    .collection:hover { background: var(--mat-sys-surface-container); }
    .cover { aspect-ratio: 4 / 3; display: grid; place-items: center; background: var(--mat-sys-secondary-container); }
    .cover img { width: 100%; height: 100%; object-fit: cover; }
    .cover mat-icon { font-size: 40px; width: 40px; height: 40px; color: var(--mat-sys-on-secondary-container); }
    .body { padding: 12px 16px; }
    h3 { margin: 0 0 4px; font: var(--mat-sys-title-medium); overflow-wrap: anywhere; }
    .body p { margin: 0; }
  `,
})
export class CollectionsTab {
  private readonly api = inject(CollectionsApi);

  protected readonly count = countText;
  protected readonly nameMax = COLLECTION_NAME_MAX;
  protected readonly name = new FormControl('', { nonNullable: true });
  /** [formGroup] e necesar ca (ngSubmit) să funcționeze; altfel browserul trimite formularul și reîncarcă pagina */
  protected readonly form = new FormGroup({ name: this.name });
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected readonly collections = rxResource({
    stream: () => this.api.list().pipe(map((res) => res.items)),
  });

  protected create() {
    const name = this.name.value.trim();
    const invalid = collectionNameError(name);
    if (invalid) return this.error.set(invalid);
    this.error.set('');
    this.busy.set(true);
    this.api.create(name).subscribe({
      next: () => {
        this.busy.set(false);
        this.form.reset();
        this.collections.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
