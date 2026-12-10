import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { FollowsApi } from '../../core/api/follows.api';
import type { UserProfile } from '../../core/api/models';
import { RecipesApi } from '../../core/api/recipes.api';
import { UsersApi } from '../../core/api/users.api';
import { AuthService } from '../../core/auth/auth.service';
import { pointsText } from '../../shared/gamification';
import { apiErrorMessage } from '../../shared/errors';
import { countText } from '../../shared/labels';
import { RecipeCard } from '../../shared/recipe-card';
import { ReportMenu } from '../../shared/report-menu';
import { CollectionsTab } from '../collections/collections-tab';
import { ProgressTab } from './progress-tab';

/** Taburile profilului propriu; cel activ stă în URL: ?tab=retete|colectii|progres */
const TABS = ['retete', 'colectii', 'progres'] as const;

/**
 * Profilul unui utilizator. Pe profilul propriu, taburile „Colecții” (U7) și „Progres” (U12): puncte,
 * rang următor, insigne pe tehnici și istoricul punctelor. Pe profilul altcuiva, butonul „Urmărește” (U8).
 */
@Component({
  selector: 'app-profile-page',
  imports: [
    NgTemplateOutlet, RouterLink, RecipeCard, MatButtonModule, MatIconModule, MatChipsModule, MatProgressSpinnerModule,
    MatTabsModule, CollectionsTab, ProgressTab, ReportMenu,
  ],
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
          <div class="name-row">
            <h1>{{ p.displayName }}</h1>
            <app-report-menu targetType="USER" [targetId]="p.id" [authorId]="p.id" />
          </div>
          <p class="muted">&#64;{{ p.username }} · {{ p.rankLabel }} · {{ pts(p.points) }}</p>
          @if (p.bio) {
            <p>{{ p.bio }}</p>
          }
          <p class="muted">
            {{ count(p.recipesCount, 'rețetă publică', 'rețete publice') }} · {{ count(followers(), 'urmăritor', 'urmăritori') }} ·
            urmărește {{ p.followingCount }}
          </p>
          @if (isMe()) {
            <a mat-stroked-button routerLink="/settings"><mat-icon>settings</mat-icon> Setări cont</a>
          } @else if (!auth.isLoggedIn()) {
            <a mat-flat-button routerLink="/login" [queryParams]="{ returnUrl: router.url }"><mat-icon>person_add</mat-icon> Urmărește</a>
          } @else if (followed()) {
            <button mat-stroked-button class="follow" (click)="toggleFollow(p)" [disabled]="followBusy()" aria-pressed="true">
              <mat-icon>check</mat-icon> Urmărești
            </button>
          } @else {
            <button mat-flat-button class="follow" (click)="toggleFollow(p)" [disabled]="followBusy()" aria-pressed="false">
              <mat-icon>person_add</mat-icon> Urmărește
            </button>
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

      <ng-template #recipeGrid>
        <div class="recipe-grid">
          @for (r of recipes.value(); track r.id) {
            <app-recipe-card [recipe]="r" />
          } @empty {
            <p class="empty-state">Nicio rețetă încă.</p>
          }
        </div>
      </ng-template>

      @if (isMe()) {
        <!-- Colecțiile (U7) și progresul (U12) sunt doar pe profilul propriu; tabul activ stă în URL: ?tab=colectii|progres -->
        <mat-tab-group class="tabs" mat-stretch-tabs="false" [selectedIndex]="tabIndex()" (selectedIndexChange)="selectTab($event)">
          <mat-tab label="Rețetele mele">
            <ng-template matTabContent>
              <div class="tab-body"><ng-container [ngTemplateOutlet]="recipeGrid" /></div>
            </ng-template>
          </mat-tab>
          <mat-tab label="Colecții">
            <ng-template matTabContent><app-collections-tab /></ng-template>
          </mat-tab>
          <mat-tab label="Progres">
            <ng-template matTabContent><app-progress-tab /></ng-template>
          </mat-tab>
        </mat-tab-group>
      } @else {
        <h2>Rețete</h2>
        <ng-container [ngTemplateOutlet]="recipeGrid" />
      }
    }
  `,
  styles: `
    .header { display: flex; gap: 24px; align-items: flex-start; }
    .header h1 { margin: 0; }
    .name-row { display: flex; align-items: center; gap: 4px; }
    .avatar { width: 96px; height: 96px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
    .placeholder { display: grid; place-items: center; background: var(--mat-sys-secondary-container); }
    .tabs { margin-top: 24px; }
    .follow, .header a[mat-flat-button] { min-height: 44px; }
    .tab-body { padding-top: 16px; }
    @media (max-width: 720px) { .header { flex-direction: column; align-items: center; text-align: center; } .name-row { justify-content: center; } }
  `,
})
export class ProfilePage {
  private readonly users = inject(UsersApi);
  private readonly recipesApi = inject(RecipesApi);
  private readonly followsApi = inject(FollowsApi);
  private readonly snack = inject(MatSnackBar);
  protected readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);

  readonly username = input.required<string>();
  protected readonly pts = pointsText;
  protected readonly count = countText;
  /** ?tab=retete|colectii|progres */
  readonly tab = input<string>();
  protected readonly tabIndex = computed(() => Math.max(0, TABS.indexOf(this.tab() as (typeof TABS)[number])));

  protected selectTab(index: number) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: TABS[index] },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  protected readonly isMe = computed(() => this.auth.user()?.username.toLowerCase() === this.username().toLowerCase());

  protected readonly profile = rxResource({
    params: () => this.username(),
    stream: ({ params }) => this.users.profile(params).pipe(map((r) => r.user)),
  });

  /** Urmărirea (U8) se schimbă optimist, apoi se aliniază cu răspunsul serverului. */
  protected readonly followed = linkedSignal(() => this.profile.hasValue() && this.profile.value().followedByMe);
  protected readonly followers = linkedSignal(() => (this.profile.hasValue() ? this.profile.value().followersCount : 0));
  protected readonly followBusy = signal(false);

  protected toggleFollow(p: UserProfile) {
    const next = !this.followed();
    this.followed.set(next);
    this.followers.update((n) => Math.max(0, n + (next ? 1 : -1)));
    this.followBusy.set(true);
    (next ? this.followsApi.follow(p.id) : this.followsApi.unfollow(p.id)).subscribe({
      next: (r) => {
        this.followed.set(r.following);
        this.followers.set(r.followersCount);
        this.followBusy.set(false);
        if (r.following) this.snack.open(`Gata! Ce publică și ce gătește ${p.displayName} apare acum pe Acasă, în fluxul tău.`, undefined, { duration: 4000 });
      },
      error: (err) => {
        this.followed.set(!next);
        this.followers.update((n) => Math.max(0, n + (next ? -1 : 1)));
        this.followBusy.set(false);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }

  /** Pe profilul propriu apar și rețetele private / doar cu link. */
  protected readonly recipes = rxResource({
    params: () => ({ username: this.username(), mine: this.isMe() }),
    stream: ({ params }) =>
      this.recipesApi
        .list(params.mine ? { mine: true, pageSize: 50 } : { author: params.username, pageSize: 50 })
        .pipe(map((r) => r.items)),
  });
}
