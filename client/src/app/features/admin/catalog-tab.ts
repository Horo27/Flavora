import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { AdminApi } from '../../core/api/admin.api';
import type { CatalogInput, CatalogItem, CatalogKind, Paginated } from '../../core/api/models';
import { CATALOG_DESCRIPTION_MAX, CATALOG_NAME_MAX, catalogFormError } from '../../shared/admin';
import { apiErrorMessage } from '../../shared/errors';
import { CATALOG_LABELS, countText } from '../../shared/labels';

type CatalogForm = FormGroup<{
  name: FormControl<string>;
  description: FormControl<string>;
  isStaple: FormControl<boolean>;
  gramsPerMl: FormControl<number | null>;
  gramsPerPiece: FormControl<number | null>;
}>;

const newForm = (item?: CatalogItem): CatalogForm =>
  new FormGroup({
    name: new FormControl(item?.name ?? '', { nonNullable: true }),
    description: new FormControl(item?.description ?? '', { nonNullable: true }),
    isStaple: new FormControl(item?.isStaple ?? false, { nonNullable: true }),
    gramsPerMl: new FormControl<number | null>(item?.gramsPerMl ?? null),
    gramsPerPiece: new FormControl<number | null>(item?.gramsPerPiece ?? null),
  });

/** Un tab din catalog (A2): categorii, tehnici sau ingrediente. Adăugare, editare pe loc și ștergere. */
@Component({
  selector: 'app-catalog-tab',
  imports: [
    NgTemplateOutlet, ReactiveFormsModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <ng-template #fields let-f>
      <mat-form-field class="name">
        <mat-label>Nume</mat-label>
        <input matInput [formControl]="f.controls.name" [maxlength]="nameMax" />
      </mat-form-field>
      @if (kind() === 'techniques') {
        <mat-form-field class="wide">
          <mat-label>Descriere (opțional)</mat-label>
          <textarea matInput [formControl]="f.controls.description" rows="2" [maxlength]="descriptionMax"></textarea>
        </mat-form-field>
      }
      @if (kind() === 'ingredients') {
        <mat-form-field class="grams">
          <mat-label>Grame la 1 ml</mat-label>
          <input matInput type="number" [formControl]="f.controls.gramsPerMl" min="0" step="0.01" inputmode="decimal" />
          <mat-hint>Pentru cană și lingură</mat-hint>
        </mat-form-field>
        <mat-form-field class="grams">
          <mat-label>Grame la o bucată</mat-label>
          <input matInput type="number" [formControl]="f.controls.gramsPerPiece" min="0" step="1" inputmode="decimal" />
          <mat-hint>Ex. un ou ≈ 55 g</mat-hint>
        </mat-form-field>
        <mat-checkbox [formControl]="f.controls.isStaple" class="staple">De bază (sare, apă, ulei): îl are oricine</mat-checkbox>
      }
    </ng-template>

    <form class="add card" [formGroup]="addForm" (ngSubmit)="add()">
      <h2>Adaugă {{ labels().feminine ? 'o' : 'un' }} {{ labels().noun }}</h2>
      <div class="fields">
        <ng-container *ngTemplateOutlet="fields; context: { $implicit: addForm }" />
      </div>
      @if (addError()) {
        <p class="error-text" role="alert">{{ addError() }}</p>
      }
      <button mat-flat-button type="submit" [disabled]="busy()"><mat-icon>add</mat-icon> Adaugă</button>
    </form>

    @if (kind() === 'ingredients') {
      <mat-form-field class="search" subscriptSizing="dynamic">
        <mat-label>Caută un ingredient</mat-label>
        <mat-icon matPrefix>search</mat-icon>
        <input matInput [formControl]="search" type="search" />
      </mat-form-field>
    }

    @if (list.error()) {
      <p class="error-text" role="alert">Lista nu s-a putut încărca.</p>
    } @else if (!list.hasValue()) {
      <mat-spinner diameter="40" />
    } @else {
      <p class="muted">{{ list.value().total }} în total</p>
      <ul class="items">
        @for (item of items(); track item.id) {
          <li class="item card">
            @if (editing() === item.id) {
              <form [formGroup]="editForm" (ngSubmit)="save(item)">
                <div class="fields">
                  <ng-container *ngTemplateOutlet="fields; context: { $implicit: editForm }" />
                </div>
                @if (editError()) {
                  <p class="error-text" role="alert">{{ editError() }}</p>
                }
                <div class="row">
                  <button mat-flat-button type="submit" [disabled]="busy()">Salvează</button>
                  <button mat-button type="button" (click)="editing.set(null)" [disabled]="busy()">Renunță</button>
                </div>
              </form>
            } @else {
              <div class="summary">
                <div class="text">
                  <strong class="item-name">{{ item.name }}</strong>
                  <span class="muted slug">{{ item.slug }}</span>
                  <div class="muted usage">{{ usage(item.recipesCount) }}</div>
                  @if (item.description) {
                    <p class="description">{{ item.description }}</p>
                  }
                  @if (kind() === 'ingredients') {
                    <div class="row extras">
                      @if (item.isStaple) {
                        <span class="chip">De bază</span>
                      }
                      @if (item.gramsPerMl) {
                        <span class="chip">1 ml ≈ {{ item.gramsPerMl }} g</span>
                      }
                      @if (item.gramsPerPiece) {
                        <span class="chip">1 buc. ≈ {{ item.gramsPerPiece }} g</span>
                      }
                    </div>
                  }
                </div>
                <div class="row buttons">
                  <button mat-stroked-button (click)="startEdit(item)" [disabled]="busy()" [attr.aria-label]="'Editează ' + item.name">
                    <mat-icon>edit</mat-icon> Editează
                  </button>
                  <button mat-button class="danger" (click)="remove(item)" [disabled]="busy()" [attr.aria-label]="'Șterge ' + item.name">
                    <mat-icon>delete</mat-icon> Șterge
                  </button>
                </div>
              </div>
            }
          </li>
        } @empty {
          <li class="empty-state">Nimic aici.</li>
        }
      </ul>
      @if (items().length < list.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="list.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    .card {
      padding: 14px 16px; border-radius: 16px;
      border: 1px solid var(--mat-sys-outline-variant); background: var(--mat-sys-surface-container-low);
    }
    .add { margin-bottom: 16px; }
    .add h2 { margin: 0 0 12px; font: var(--mat-sys-title-medium); }
    .fields { display: flex; flex-wrap: wrap; gap: 0 12px; align-items: flex-start; }
    .name { flex: 1 1 260px; max-width: 420px; }
    .wide { flex: 1 1 100%; }
    .grams { flex: 0 1 200px; }
    .staple { flex: 1 1 100%; margin: 4px 0 12px; }
    .search { width: 100%; max-width: 420px; margin-bottom: 8px; }
    .items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .summary { display: flex; gap: 12px; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; }
    .text { min-width: 0; flex: 1 1 240px; }
    .item-name { font: var(--mat-sys-title-medium); overflow-wrap: anywhere; }
    .slug { margin-left: 8px; font: var(--mat-sys-body-small); }
    .usage { font: var(--mat-sys-body-medium); }
    .description { margin: 4px 0 0; font: var(--mat-sys-body-medium); }
    .extras { gap: 6px; margin-top: 6px; }
    .chip {
      display: inline-block; padding: 2px 10px; border-radius: 999px; font: var(--mat-sys-label-large);
      background: var(--mat-sys-surface-container-highest); color: var(--mat-sys-on-surface-variant);
    }
    .buttons { gap: 4px; }
    button { min-height: 44px; }
    .danger { color: var(--mat-sys-error); }
    .more { display: block; margin: 16px auto 0; }
  `,
})
export class CatalogTab {
  private readonly api = inject(AdminApi);
  private readonly snack = inject(MatSnackBar);

  readonly kind = input.required<CatalogKind>();
  protected readonly labels = computed(() => CATALOG_LABELS[this.kind()]);
  protected readonly nameMax = CATALOG_NAME_MAX;
  protected readonly descriptionMax = CATALOG_DESCRIPTION_MAX;

  protected readonly addForm = newForm();
  protected editForm = newForm();
  protected readonly editing = signal<number | null>(null);
  protected readonly addError = signal('');
  protected readonly editError = signal('');
  protected readonly busy = signal(false);

  protected readonly search = new FormControl('', { nonNullable: true });
  private readonly query = toSignal(this.search.valueChanges.pipe(debounceTime(300), map((q) => q.trim()), distinctUntilChanged()), { initialValue: '' });
  private readonly version = signal(0);
  protected readonly page = linkedSignal({ source: () => [this.kind(), this.query(), this.version()], computation: () => 1 });

  protected readonly list = rxResource({
    params: () => ({ kind: this.kind(), q: this.query(), page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.catalog(params.kind, params.q, params.page),
  });

  protected readonly items = linkedSignal<Paginated<CatalogItem> | undefined, CatalogItem[]>({
    source: () => (this.list.hasValue() ? this.list.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected usage(n: number) {
    const f = this.labels().feminine;
    return n === 0 ? `${f ? 'Nefolosită' : 'Nefolosit'} în rețete` : `${f ? 'Folosită' : 'Folosit'} în ${countText(n, 'rețetă', 'rețete')}`;
  }

  /** „Categoria „Supe” a fost adăugată”, „Ingredientul „Tofu” a fost șters”. */
  private done(name: string, feminine: string, masculine: string) {
    const { one, feminine: f } = this.labels();
    this.snack.open(`${one.charAt(0).toUpperCase() + one.slice(1)} „${name}” a fost ${f ? feminine : masculine}`, undefined, { duration: 3000 });
  }

  private input(form: CatalogForm): CatalogInput {
    const v = form.getRawValue();
    const name = v.name.trim();
    if (this.kind() === 'techniques') return { name, description: v.description.trim() || null };
    if (this.kind() === 'ingredients') return { name, isStaple: v.isStaple, gramsPerMl: v.gramsPerMl, gramsPerPiece: v.gramsPerPiece };
    return { name };
  }

  protected add() {
    const input = this.input(this.addForm);
    const invalid = catalogFormError({ ...input, name: input.name ?? '' });
    if (invalid) return this.addError.set(invalid);
    this.addError.set('');
    this.busy.set(true);
    this.api.createItem(this.kind(), input).subscribe({
      next: (item) => {
        this.busy.set(false);
        this.addForm.reset();
        this.version.update((v) => v + 1);
        this.done(item.name, 'adăugată', 'adăugat');
      },
      error: (err) => {
        this.busy.set(false);
        this.addError.set(apiErrorMessage(err));
      },
    });
  }

  protected startEdit(item: CatalogItem) {
    this.editForm = newForm(item);
    this.editError.set('');
    this.editing.set(item.id);
  }

  protected save(item: CatalogItem) {
    const input = this.input(this.editForm);
    const invalid = catalogFormError({ ...input, name: input.name ?? '' });
    if (invalid) return this.editError.set(invalid);
    this.editError.set('');
    this.busy.set(true);
    this.api.updateItem(this.kind(), item.id, input).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.editing.set(null);
        this.version.update((v) => v + 1);
        this.done(saved.name, 'salvată', 'salvat');
      },
      error: (err) => {
        this.busy.set(false);
        this.editError.set(apiErrorMessage(err));
      },
    });
  }

  protected remove(item: CatalogItem) {
    if (!confirm(`Ștergi ${this.labels().one} „${item.name}”?`)) return;
    this.busy.set(true);
    this.api.deleteItem(this.kind(), item.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.version.update((v) => v + 1);
        this.done(item.name, 'ștearsă', 'șters');
      },
      error: (err) => {
        this.busy.set(false);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }
}
