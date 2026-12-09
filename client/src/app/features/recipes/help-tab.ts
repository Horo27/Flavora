import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { HelpApi } from '../../core/api/help.api';
import type { HelpRequest, Paginated } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';
import { PhotoPicker } from '../../shared/photo-picker';
import { HelpRequestCard } from './help-request-card';

const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 2000; // ca în server (help/schemas.ts)

/** Tabul „Ajutor” (U10, U11): cererile de ajutor ale rețetei și formularul „Cere ajutor”. */
@Component({
  selector: 'app-help-tab',
  imports: [
    ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule,
    MatProgressSpinnerModule, PhotoPicker, HelpRequestCard,
  ],
  template: `
    <div class="toolbar">
      @if (!auth.isLoggedIn()) {
        <a mat-stroked-button [routerLink]="['/login']" [queryParams]="{ returnUrl: router.url }">
          <mat-icon>help</mat-icon> Intră în cont ca să ceri ajutor
        </a>
      } @else if (canWrite() && !asking()) {
        <button mat-stroked-button (click)="asking.set(true)"><mat-icon>help</mat-icon> Cere ajutor</button>
      }
    </div>

    @if (asking()) {
      <form class="ask stack" [formGroup]="askForm" (ngSubmit)="ask()">
        <mat-form-field>
          <mat-label>Ce problemă ai cu rețeta?</mat-label>
          <textarea matInput formControlName="description" rows="3" [maxlength]="descriptionMax"
            placeholder="Ex.: aluatul nu a crescut după o oră"></textarea>
        </mat-form-field>
        <app-photo-picker [(file)]="photo" label="Adaugă o poză (opțional)" />
        @if (askError()) {
          <p class="error-text" role="alert">{{ askError() }}</p>
        }
        <div class="row">
          <button mat-flat-button type="submit" [disabled]="busy()">Trimite cererea</button>
          <button mat-button type="button" (click)="cancelAsk()" [disabled]="busy()">Renunță</button>
        </div>
      </form>
    }

    @if (requests.error()) {
      <p class="error-text">Nu am putut încărca cererile. Încearcă din nou.</p>
    } @else if (!requests.hasValue() && requests.isLoading()) {
      <mat-spinner diameter="32" />
    } @else {
      <div class="list">
        @for (r of items(); track r.id) {
          <app-help-request-card
            [request]="r"
            [share]="share()"
            [recipeIsMine]="recipeIsMine()"
            [canWrite]="canWrite()"
            [highlighted]="r.id === highlightId()"
            (changed)="changed.emit()"
          />
        } @empty {
          <p class="empty-state">Nicio cerere de ajutor. Dacă ceva nu iese, întreabă comunitatea.</p>
        }
      </div>
      @if (requests.hasValue() && items().length < requests.value().total) {
        <button mat-stroked-button class="more" (click)="page.set(page() + 1)" [disabled]="requests.isLoading()">Arată mai multe</button>
      }
    }
  `,
  styles: `
    :host { display: block; padding-top: 16px; }
    .toolbar { margin-bottom: 16px; }
    .toolbar a, .toolbar button, .ask button { min-height: 44px; }
    .ask { margin-bottom: 24px; padding: 16px; border-radius: 16px; background: var(--mat-sys-surface-container); }
    .list { display: flex; flex-direction: column; gap: 16px; }
    .more { display: block; margin: 16px auto 0; min-height: 44px; }
  `,
})
export class HelpTab {
  private readonly api = inject(HelpApi);
  private readonly snack = inject(MatSnackBar);
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);

  readonly recipeId = input.required<string>();
  readonly share = input<string>();
  readonly recipeIsMine = input(false);
  readonly canWrite = input(false);
  /** crește când pagina vrea lista reîncărcată */
  readonly version = input(0);
  /** cererea creată tocmai dintr-un „Nu a ieșit” */
  readonly highlightId = input<string>();
  /** o cerere, un răspuns sau o marcare nouă: pagina reîncarcă lista și rețeta */
  readonly changed = output<void>();

  protected readonly descriptionMax = DESCRIPTION_MAX;
  protected readonly asking = signal(false);
  protected readonly description = new FormControl('', { nonNullable: true });
  /** [formGroup] e necesar ca (ngSubmit) să funcționeze; altfel browserul trimite formularul și reîncarcă pagina */
  protected readonly askForm = new FormGroup({ description: this.description });
  protected readonly photo = signal<File | null>(null);
  protected readonly askError = signal('');
  protected readonly busy = signal(false);

  protected readonly page = linkedSignal({ source: () => [this.recipeId(), this.version()], computation: () => 1 });

  protected readonly requests = rxResource({
    params: () => ({ id: this.recipeId(), share: this.share(), page: this.page(), v: this.version() }),
    stream: ({ params }) => this.api.list(params.id, params.page, params.share),
  });

  protected readonly items = linkedSignal<Paginated<HelpRequest> | undefined, HelpRequest[]>({
    source: () => (this.requests.hasValue() ? this.requests.value() : undefined),
    computation: (res, previous) => {
      if (!res) return previous?.value ?? [];
      return res.page === 1 ? res.items : [...(previous?.value ?? []), ...res.items];
    },
  });

  protected ask() {
    const text = this.description.value.trim();
    if (text.length < DESCRIPTION_MIN) return this.askError.set(`Descrie problema în cel puțin ${DESCRIPTION_MIN} caractere`);
    this.askError.set('');
    this.busy.set(true);
    this.api.ask(this.recipeId(), text, this.photo()).subscribe({
      next: () => {
        this.busy.set(false);
        this.cancelAsk();
        this.snack.open('Am publicat cererea. Comunitatea îți poate răspunde aici.', undefined, { duration: 4000 });
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.askError.set(apiErrorMessage(err));
      },
    });
  }

  protected cancelAsk() {
    this.asking.set(false);
    this.description.reset();
    this.photo.set(null);
    this.askError.set('');
  }
}
