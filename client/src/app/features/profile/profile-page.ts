import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { RecipesApi } from '../../core/api/recipes.api';
import { UsersApi } from '../../core/api/users.api';
import { AuthService } from '../../core/auth/auth.service';
import { RecipeCard } from '../../shared/recipe-card';

/**
 * Profilul unui utilizator. Sprint 3 adaugă tabul „Progres” (U12): puncte, rang următor, insigne pe tehnici.
 * Sprint 5 adaugă butonul „Urmărește” (U8).
 */
@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, RecipeCard, MatButtonModule, MatIconModule, MatChipsModule, MatProgressSpinnerModule],
  template: `
    @if (profile.isLoading()) {
      <mat-spinner diameter="40" />
    } @else if (profile.error()) {
      <div class="empty-state"><h1>Utilizatorul nu există</h1></div>
    } @else if (profile.hasValue()) {
      @let p = profile.value();
      <section class="header">
        @if (p.avatarUrl) {
          <img class="avatar" [src]="p.avatarUrl" alt="" />
        } @else {
          <div class="avatar placeholder"><mat-icon>person</mat-icon></div>
        }
        <div>
          <h1>{{ p.displayName }}</h1>
          <p class="muted">&#64;{{ p.username }} · {{ p.rankLabel }} · {{ p.points }} puncte</p>
          @if (p.bio) {
            <p>{{ p.bio }}</p>
          }
          <p class="muted">{{ p.recipesCount }} rețete publice · {{ p.followersCount }} urmăritori</p>
          @if (isMe()) {
            <a mat-stroked-button routerLink="/settings"><mat-icon>settings</mat-icon> Setări cont</a>
          }
        </div>
      </section>

      @if (p.badges.length) {
        <h2>Insigne</h2>
        <mat-chip-set>
          @for (b of p.badges; track b.id) {
            <mat-chip>{{ b.name }}</mat-chip>
          }
        </mat-chip-set>
      }

      <h2>{{ isMe() ? 'Rețetele mele' : 'Rețete' }}</h2>
      <div class="recipe-grid">
        @for (r of recipes.value(); track r.id) {
          <app-recipe-card [recipe]="r" />
        } @empty {
          <p class="empty-state">Nicio rețetă încă.</p>
        }
      </div>
    }
  `,
  styles: `
    .header { display: flex; gap: 24px; align-items: flex-start; }
    .header h1 { margin: 0; }
    .avatar { width: 96px; height: 96px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
    .placeholder { display: grid; place-items: center; background: var(--mat-sys-secondary-container); }
    @media (max-width: 720px) { .header { flex-direction: column; align-items: center; text-align: center; } }
  `,
})
export class ProfilePage {
  private readonly users = inject(UsersApi);
  private readonly recipesApi = inject(RecipesApi);
  private readonly auth = inject(AuthService);

  readonly username = input.required<string>();
  protected readonly isMe = computed(() => this.auth.user()?.username.toLowerCase() === this.username().toLowerCase());

  protected readonly profile = rxResource({
    params: () => this.username(),
    stream: ({ params }) => this.users.profile(params).pipe(map((r) => r.user)),
  });

  /** Pe profilul propriu apar și rețetele private / doar cu link. */
  protected readonly recipes = rxResource({
    params: () => ({ username: this.username(), mine: this.isMe() }),
    stream: ({ params }) =>
      this.recipesApi
        .list(params.mine ? { mine: true, pageSize: 50 } : { author: params.username, pageSize: 50 })
        .pipe(map((r) => r.items)),
  });
}
