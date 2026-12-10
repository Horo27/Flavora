import { Component, computed, ElementRef, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { RecipesApi } from '../../core/api/recipes.api';
import { SocialApi } from '../../core/api/social.api';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';
import { ReportMenu } from '../../shared/report-menu';
import { rewardMessage } from '../../shared/gamification';
import { cookedCountText, DIFFICULTY_LABELS, formatMinutes } from '../../shared/labels';
import { canShareNatively, recipeShareLink } from '../../shared/share';
import { SaveDialog, type SaveDialogData } from '../collections/save-dialog';
import { CommentsTab } from './comments-tab';
import { CookedDialog, type CookedDialogData, type CookedDialogResult } from './cooked-dialog';
import { CookedTab } from './cooked-tab';
import { HelpTab } from './help-tab';
import { RecipeIngredients } from './recipe-ingredients';
import { UsefulTips } from './useful-tips';

/** Taburile de sub rețetă; cel activ stă în URL: ?tab=gatit|ajutor|comentarii */
const TABS = ['gatit', 'ajutor', 'comentarii'] as const;

/**
 * Pagina rețetei: ingredientele cu selectorul de porții (U4, CS5, în recipe-ingredients.ts),
 * butonul „Am gătit-o” (U9), aprecierea și distribuirea (U6), „Salvează” în colecții (U7), sfaturile utile fixate sus (U11)
 * și taburile „Am gătit-o”, „Ajutor” și „Comentarii” (U9–U11, U6).
 * Urmează: modul pas cu pas (U5).
 */
@Component({
  selector: 'app-recipe-detail-page',
  imports: [
    RouterLink, MatButtonModule, MatIconModule, MatChipsModule, MatProgressSpinnerModule, MatTabsModule,
    CookedTab, CommentsTab, HelpTab, RecipeIngredients, ReportMenu, UsefulTips,
  ],
  template: `
    @if (recipe.error()) {
      <div class="empty-state">
        <h1>Rețeta nu a fost găsită</h1>
        <a mat-flat-button routerLink="/">Înapoi acasă</a>
      </div>
    } @else if (!recipe.hasValue()) {
      <!-- la reîncărcare (după „Am gătit-o”) rețeta rămâne afișată, fără spinner -->
      <mat-spinner diameter="40" />
    } @else {
      @let r = recipe.value();
      @if (r.images.length) {
        <div class="gallery">
          @for (img of r.images; track img.id) {
            <img [src]="img.url" [alt]="r.title" />
          }
        </div>
      }

      <h1>{{ r.title }}</h1>
      <p class="muted">
        de <a [routerLink]="['/u', r.author.username]">{{ r.author.displayName }}</a> · {{ r.author.rankLabel }}
      </p>

      @if (r.status === 'HIDDEN') {
        <p class="error-text">Rețeta este ascunsă de moderatori și nu este vizibilă celorlalți.</p>
      }

      <div class="facts">
        <span><mat-icon>schedule</mat-icon>{{ minutes(r.prepMinutes) }}</span>
        <span><mat-icon>signal_cellular_alt</mat-icon>{{ difficulty[r.difficulty] }}</span>
        <span><mat-icon>soup_kitchen</mat-icon>{{ cookedText(r.cookedCount) }}</span>
      </div>

      <div class="actions">
        @if (canWrite()) {
          <button mat-flat-button class="cooked-button" (click)="openCooked(r.id, r.title)">
            <mat-icon>restaurant</mat-icon> Am gătit-o
          </button>
        }
        <button
          mat-stroked-button
          class="like"
          [class.liked]="liked()"
          (click)="toggleLike(r.id)"
          [disabled]="likeBusy() || (auth.isLoggedIn() && !canWrite())"
          [attr.aria-pressed]="liked()"
          [attr.aria-label]="(liked() ? 'Retrage aprecierea' : 'Apreciază rețeta') + ' (' + likes() + ')'"
        >
          <mat-icon>{{ liked() ? 'favorite' : 'favorite_border' }}</mat-icon> {{ likes() }}
        </button>
        @if (canWrite()) {
          <button mat-stroked-button (click)="openSave(r.id, r.title)"><mat-icon>bookmark_add</mat-icon> Salvează</button>
        }
        @if (shareLink(); as link) {
          <button mat-stroked-button (click)="shareRecipe(r.title, link)">
            <mat-icon>{{ nativeShare ? 'share' : 'link' }}</mat-icon> {{ nativeShare ? 'Distribuie' : 'Copiază linkul' }}
          </button>
        }
        <app-report-menu targetType="RECIPE" [targetId]="r.id" [authorId]="r.author.id" [share]="share()" />
      </div>

      <mat-chip-set aria-label="Categorie și tehnici">
        <mat-chip>{{ r.category.name }}</mat-chip>
        @for (t of r.techniques; track t.id) {
          <mat-chip>{{ t.name }}</mat-chip>
        }
      </mat-chip-set>

      @if (r.isAuthor) {
        <div class="row author-actions">
          <a mat-stroked-button [routerLink]="['/recipes', r.id, 'edit']"><mat-icon>edit</mat-icon> Editează</a>
          <button mat-button class="danger" (click)="remove(r.id)"><mat-icon>delete</mat-icon> Șterge</button>
        </div>
      }

      @if (r.description) {
        <p class="description">{{ r.description }}</p>
      }

      @if (r.usefulTips.length) {
        <app-useful-tips [tips]="r.usefulTips" />
      }

      <div class="columns">
        <app-recipe-ingredients [recipe]="r" />
        <section>
          <h2>Mod de preparare</h2>
          <ol class="steps">
            @for (s of r.steps; track s.position) {
              <li>{{ s.text }}</li>
            }
          </ol>
        </section>
      </div>

      <mat-tab-group
        #tabs
        class="community"
        mat-stretch-tabs="false"
        [selectedIndex]="tabIndex()"
        (selectedIndexChange)="selectTab($event)"
      >
        <mat-tab [label]="'Am gătit-o (' + r.cookedCount + ')'">
          <ng-template matTabContent>
            <app-cooked-tab [recipeId]="r.id" [share]="share()" [version]="cookedVersion()" (changed)="onCookedChanged()" />
          </ng-template>
        </mat-tab>
        <mat-tab [label]="'Ajutor (' + r.helpRequestsCount + ')'">
          <ng-template matTabContent>
            <app-help-tab
              [recipeId]="r.id"
              [share]="share()"
              [recipeIsMine]="r.isAuthor"
              [canWrite]="canWrite()"
              [version]="helpVersion()"
              [highlightId]="newHelpRequestId() ?? cerere()"
              (changed)="onHelpChanged()"
            />
          </ng-template>
        </mat-tab>
        <mat-tab [label]="'Comentarii (' + r.commentsCount + ')'">
          <ng-template matTabContent>
            <app-comments-tab
              [recipeId]="r.id"
              [share]="share()"
              [canWrite]="canWrite()"
              [version]="commentsVersion()"
              (changed)="onCommentsChanged()"
            />
          </ng-template>
        </mat-tab>
      </mat-tab-group>
    }
  `,
  styles: `
    .gallery { display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x mandatory; border-radius: 16px; margin-bottom: 8px; }
    .gallery img { height: 320px; max-width: 90%; object-fit: cover; border-radius: 16px; scroll-snap-align: start; }
    .facts { display: flex; flex-wrap: wrap; gap: 16px; margin: 12px 0; }
    .facts span { display: inline-flex; align-items: center; gap: 4px; }
    .author-actions { margin: 16px 0; }
    .danger { color: var(--mat-sys-error); }
    .description { font: var(--mat-sys-body-large); white-space: pre-line; }
    .columns { display: grid; grid-template-columns: minmax(240px, 1fr) 2fr; gap: 32px; }
    .steps { padding-left: 24px; margin: 0; }
    .steps li { margin-bottom: 16px; font-size: 1.15rem; line-height: 1.6; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 8px; }
    .actions button { min-height: 48px; }
    .like.liked mat-icon { color: var(--mat-sys-error); }
    .community { margin-top: 32px; }
    @media (max-width: 720px) { .columns { grid-template-columns: 1fr; gap: 0; } .gallery img { height: 240px; } .cooked-button { flex: 1 1 100%; } }
  `,
})
export class RecipeDetailPage {
  private readonly api = inject(RecipesApi);
  private readonly social = inject(SocialApi);
  protected readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  readonly id = input.required<string>();
  /** ?share=<token> pentru rețetele „doar cu link” */
  readonly share = input<string>();
  /** ?tab=gatit|ajutor|comentarii */
  readonly tab = input<string>();
  /** ?cerere=<id>: cererea de ajutor evidențiată în tabul Ajutor (linkurile din notificări, U15) */
  readonly cerere = input<string>();

  protected readonly tabIndex = computed(() => Math.max(0, TABS.indexOf(this.tab() as (typeof TABS)[number])));
  /** cresc ca taburile să-și reîncarce listele */
  protected readonly cookedVersion = signal(0);
  protected readonly helpVersion = signal(0);
  protected readonly commentsVersion = signal(0);
  /** cererea creată dintr-un „Nu a ieșit”, evidențiată în tabul Ajutor */
  protected readonly newHelpRequestId = signal<string | undefined>(undefined);
  private readonly tabs = viewChild('tabs', { read: ElementRef });

  /** Ca în server (assertCanAct): „Am gătit-o”, cereri și răspunsuri doar pe rețete publice sau ale tale. */
  protected readonly canWrite = computed(() => {
    const r = this.recipe.hasValue() ? this.recipe.value() : null;
    return !!r && r.status === 'VISIBLE' && (r.visibility === 'PUBLIC' || r.isAuthor);
  });

  protected readonly difficulty = DIFFICULTY_LABELS;
  protected readonly minutes = formatMinutes;
  protected readonly cookedText = cookedCountText;

  protected readonly recipe = rxResource({
    params: () => ({ id: this.id(), share: this.share() }),
    stream: ({ params }) => this.api.get(params.id, params.share).pipe(map((res) => res.recipe)),
  });

  /** Aprecierea (U6) se schimbă optimist, apoi se aliniază cu răspunsul serverului; la reîncărcare vine din rețetă. */
  protected readonly liked = linkedSignal(() => this.recipe.hasValue() && this.recipe.value().likedByMe);
  protected readonly likes = linkedSignal(() => (this.recipe.hasValue() ? this.recipe.value().likesCount : 0));
  protected readonly likeBusy = signal(false);

  protected readonly nativeShare = canShareNatively();
  protected readonly shareLink = computed(() =>
    this.recipe.hasValue() ? recipeShareLink(location.origin, this.recipe.value(), this.share()) : null,
  );

  protected selectTab(index: number) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: TABS[index] },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** „Am gătit-o”: dacă nu ești logat, te duce la login și te aduce înapoi. */
  protected openCooked(recipeId: string, recipeTitle: string) {
    if (!this.auth.isLoggedIn()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.dialog
      .open<CookedDialog, CookedDialogData, CookedDialogResult>(CookedDialog, {
        data: { recipeId, recipeTitle },
        width: '560px',
        maxWidth: '95vw',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .subscribe((result) => result && this.afterCooked(result));
  }

  private afterCooked(result: CookedDialogResult) {
    this.recipe.reload(); // cookedCount și numărul de cereri
    if (result.outcome === 'FAILED') {
      this.newHelpRequestId.set(result.helpRequestId);
      this.helpVersion.update((v) => v + 1);
      this.selectTab(1);
      this.snack.open('Am creat cererea de ajutor. Comunitatea îți poate răspunde aici.', 'OK', { duration: 6000 });
    } else {
      this.cookedVersion.update((v) => v + 1);
      this.selectTab(0);
      const ref = this.snack.open(rewardMessage(result.reward!), 'Detalii', { duration: 10000 });
      ref.onAction().subscribe(() => void this.router.navigateByUrl('/puncte'));
    }
    this.tabs()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected onCookedChanged() {
    this.cookedVersion.update((v) => v + 1);
    this.recipe.reload();
  }

  protected onHelpChanged() {
    this.helpVersion.update((v) => v + 1);
    this.recipe.reload(); // sfaturile fixate și numărul de cereri
  }

  protected toggleLike(recipeId: string) {
    if (!this.auth.isLoggedIn()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    const wasLiked = this.liked();
    const before = this.likes();
    this.liked.set(!wasLiked);
    this.likes.set(Math.max(0, before + (wasLiked ? -1 : 1)));
    this.likeBusy.set(true);
    (wasLiked ? this.social.unlike(recipeId) : this.social.like(recipeId)).subscribe({
      next: (res) => {
        this.likeBusy.set(false);
        this.liked.set(res.liked);
        this.likes.set(res.likesCount);
      },
      error: (err) => {
        this.likeBusy.set(false);
        this.liked.set(wasLiked);
        this.likes.set(before);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }

  /** „Salvează” în colecții (U7): dacă nu ești logat, te duce la login și te aduce înapoi. */
  protected openSave(recipeId: string, recipeTitle: string) {
    if (!this.auth.isLoggedIn()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.dialog.open<SaveDialog, SaveDialogData>(SaveDialog, {
      data: { recipeId, recipeTitle },
      width: '480px',
      maxWidth: '95vw',
      autoFocus: 'dialog',
    });
  }

  protected onCommentsChanged() {
    this.commentsVersion.update((v) => v + 1);
    this.recipe.reload(); // numărul din tab
  }

  /** Pe telefon, meniul de distribuire al sistemului; altfel copiem linkul. */
  protected async shareRecipe(title: string, link: string) {
    if (!this.nativeShare) return this.copy(link);
    try {
      await navigator.share({ title, url: link });
    } catch {
      // utilizatorul a închis meniul de distribuire
    }
  }

  protected async copy(link: string) {
    await navigator.clipboard.writeText(link);
    this.snack.open('Linkul a fost copiat', undefined, { duration: 2500 });
  }

  protected remove(id: string) {
    if (!confirm('Sigur vrei să ștergi rețeta?')) return;
    this.api.delete(id).subscribe({
      next: () => {
        this.snack.open('Rețeta a fost ștearsă', undefined, { duration: 2500 });
        void this.router.navigateByUrl('/');
      },
      error: (err) => this.snack.open(apiErrorMessage(err), 'OK'),
    });
  }
}
