import { Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { GamificationApi } from '../../core/api/gamification.api';
import type { TechniqueProgress } from '../../core/api/models';
import { pointsText, rankProgress, rankProgressText, signedPoints, techniqueProgressText } from '../../shared/gamification';
import { formatDate, POINT_REASON_LABELS } from '../../shared/labels';

/** Tabul „Progres” din profilul propriu (U12): rangul, insignele pe tehnici și istoricul punctelor. */
@Component({
  selector: 'app-progress-tab',
  imports: [RouterLink, MatIconModule, MatProgressBarModule, MatProgressSpinnerModule],
  template: `
    @if (progress.error()) {
      <p class="error-text">Nu am putut încărca progresul. Încearcă din nou.</p>
    } @else if (!progress.hasValue() || !rank()) {
      <mat-spinner diameter="32" />
    } @else {
      @let p = progress.value();
      @let rp = rank()!;
      <section class="card rank">
        <p class="label">Rangul tău</p>
        <p class="title">{{ rp.current.label }} · {{ pts(p.points) }}</p>
        <mat-progress-bar mode="determinate" [value]="rp.percent" [attr.aria-label]="rankText()" />
        <p>{{ rankText() }}</p>
        @if (rp.next) {
          <p class="muted">Deblochează: {{ rp.next.unlocks }}</p>
        }
        <a routerLink="/puncte">Cum funcționează punctele</a>
      </section>

      <h2>Insigne pe tehnici</h2>
      @if (started().length) {
        <ul class="techniques">
          @for (t of started(); track t.id) {
            <li>
              <span class="name">{{ t.name }}</span>
              <span class="medals" [attr.aria-label]="earnedText(t)">
                @for (tier of t.tiers; track tier.badgeId) {
                  <mat-icon [class]="tier.tier.toLowerCase()" [class.earned]="tier.awardedAt" [title]="tier.name">military_tech</mat-icon>
                }
              </span>
              <span class="muted">{{ techniqueText(t) }}</span>
            </li>
          }
        </ul>
      } @else {
        <p class="muted">Gătește rețetele altora și apasă „Am gătit-o”: primești insigne pentru fiecare tehnică folosită.</p>
      }
      @if (notStarted().length) {
        <p class="muted">Tehnici pe care nu le-ai încercat încă: {{ notStarted() }}</p>
      }

      <h2>Istoricul punctelor</h2>
      <ul class="history">
        @for (tx of p.transactions; track tx.id) {
          <li [class.revoked]="tx.revoked">
            <span class="amount">{{ signed(tx.amount) }}</span>
            <span class="what">
              {{ reasons[tx.reason] }}
              @if (tx.recipe) {
                · <a [routerLink]="['/recipes', tx.recipe.id]">{{ tx.recipe.title }}</a>
              }
              @if (tx.revoked) {
                <span class="muted"> (retrase)</span>
              }
            </span>
            <span class="muted date">{{ date(tx.createdAt) }}</span>
          </li>
        } @empty {
          <li class="muted">Încă nu ai puncte. Gătește o rețetă și apasă „Am gătit-o”.</li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; padding-top: 16px; }
    .card { padding: 16px; border-radius: 16px; background: var(--mat-sys-surface-container-low); }
    .card p { margin: 8px 0; }
    .label { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    .title { font: var(--mat-sys-title-large); }
    .card a { display: inline-block; padding: 10px 0; }
    .techniques, .history { list-style: none; padding: 0; margin: 0; }
    .techniques li { display: grid; grid-template-columns: 10em auto 1fr; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .medals mat-icon { opacity: 0.25; }
    .medals mat-icon.earned { opacity: 1; }
    .bronze { color: #b26a2c; }
    .silver { color: #8a8d91; }
    .gold { color: #c99a06; }
    .history li { display: grid; grid-template-columns: 5.5em 1fr auto; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .history .amount { font-weight: 700; }
    .history .revoked .amount, .history .revoked .what { text-decoration: line-through; }
    @media (max-width: 720px) {
      .techniques li { grid-template-columns: 1fr auto; }
      .techniques li .muted { grid-column: 1 / -1; }
      .history li { grid-template-columns: 5em 1fr; }
      .history .date { grid-column: 2; }
    }
  `,
})
export class ProgressTab {
  private readonly api = inject(GamificationApi);

  protected readonly reasons = POINT_REASON_LABELS;
  protected readonly date = formatDate;
  protected readonly signed = signedPoints;
  protected readonly pts = pointsText;
  protected readonly techniqueText = techniqueProgressText;

  protected readonly progress = rxResource({ stream: () => this.api.myProgress().pipe(map((r) => r.progress)) });
  private readonly rules = toSignal(this.api.rules());

  protected readonly rank = computed(() => {
    const rules = this.rules();
    return this.progress.hasValue() && rules ? rankProgress(this.progress.value().points, rules.ranks) : null;
  });
  protected readonly rankText = computed(() => {
    const rp = this.rank();
    return rp ? rankProgressText(rp) : '';
  });

  /** tehnicile la care ai gătit ceva sau ai deja o insignă, cele mai avansate primele */
  protected readonly started = computed(() =>
    (this.progress.hasValue() ? this.progress.value().techniques : [])
      .filter((t) => t.recipesCooked > 0 || t.tiers.some((tier) => tier.awardedAt))
      .sort((a, b) => b.recipesCooked - a.recipesCooked || a.name.localeCompare(b.name, 'ro')),
  );

  protected readonly notStarted = computed(() => {
    const started = new Set(this.started().map((t) => t.id));
    return (this.progress.hasValue() ? this.progress.value().techniques : [])
      .filter((t) => !started.has(t.id))
      .map((t) => t.name)
      .join(', ');
  });

  protected earnedText(t: TechniqueProgress) {
    const earned = t.tiers.filter((tier) => tier.awardedAt).map((tier) => tier.name);
    return earned.length ? `Insigne: ${earned.join(', ')}` : 'Nicio insignă încă';
  }
}
