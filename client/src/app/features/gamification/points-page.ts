import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { GamificationApi } from '../../core/api/gamification.api';
import type { BadgeTier } from '../../core/api/models';
import { pointsText, signedPoints } from '../../shared/gamification';
import { BADGE_TIER_LABELS, countText } from '../../shared/labels';

const TIERS: BadgeTier[] = ['BRONZE', 'SILVER', 'GOLD'];

/**
 * „Cum funcționează punctele” (Q3): regulile de punctare, limitele anti-abuz, rangurile și insignele,
 * citite de la server (GET /gamification/rules), ca să nu fie dublate în client.
 */
@Component({
  selector: 'app-points-page',
  imports: [MatProgressSpinnerModule],
  template: `
    <h1>Cum funcționează punctele</h1>
    <p class="lead">
      La Flavora, punctele răsplătesc ce faci efectiv în bucătărie: rețetele pe care le gătești și sfaturile care
      rezolvă problema cuiva. Nu contează câte aprecieri strângi.
    </p>

    @if (rules.error()) {
      <p class="error-text">Nu am putut încărca regulile. Încearcă din nou.</p>
    } @else if (!rules.hasValue()) {
      <mat-spinner diameter="32" />
    } @else {
      @let r = rules.value();
      <h2>Cum primești puncte</h2>
      <table>
        <thead><tr><th>Ce faci</th><th>Cine primește</th><th class="num">Puncte</th></tr></thead>
        <tbody>
          @for (row of pointRows(); track row.action) {
            <tr [class.soon]="row.soon">
              <td>{{ row.action }}@if (row.soon) { <span class="muted"> (în curând)</span> }</td>
              <td>{{ row.who }}</td>
              <td class="num">{{ row.points }}</td>
            </tr>
          }
        </tbody>
      </table>

      <h2>Limite, ca jocul să rămână corect</h2>
      <ul class="rules">
        <li>Pentru „Mi-a ieșit” e nevoie de o <strong>poză</strong> cu ce ai gătit.</li>
        <li>Nu primești puncte pentru <strong>propria rețetă</strong> și nici de două ori pentru aceeași rețetă.</li>
        <li>Cel mult <strong>{{ count(r.limits.cookedRecipesPerDay, 'rețetă punctată', 'rețete punctate') }}</strong> în 24 de ore.</li>
        <li>Autorul primește {{ signed(r.points.recipeCookedByOther) }} doar când și tu primești puncte pentru rețeta lui.</li>
        <li>
          Același autor îți poate da puncte pentru sfaturi utile de cel mult
          <strong>{{ count(r.limits.usefulTipsSamePairPerMonth, 'dată', 'ori') }} pe lună</strong>. După aceea, sfatul tău e tot fixat
          pe rețetă, doar că nu mai aduce puncte.
        </li>
        <li>Dacă ștergi un „Am gătit-o”, punctele lui se retrag (și cele ale autorului). Insignele rămân.</li>
      </ul>

      <h2>Ranguri</h2>
      <table>
        <thead><tr><th>Rang</th><th class="num">De la</th><th>Ce deblochează</th></tr></thead>
        <tbody>
          @for (rank of r.ranks; track rank.rank) {
            <tr>
              <td><strong>{{ rank.label }}</strong></td>
              <td class="num">{{ pts(rank.minPoints) }}</td>
              <td>{{ rank.unlocks }}</td>
            </tr>
          }
        </tbody>
      </table>

      <h2>Insigne pe tehnici</h2>
      <p>
        Fiecare tehnică (Prăjire, Coacere, Frământare…) are trei insigne. Le primești după câte rețete diferite, ale altora,
        ai gătit cu succes cu tehnica respectivă. Aceeași rețetă gătită de mai multe ori se numără o singură dată.
      </p>
      <ul class="tiers">
        @for (tier of tiers; track tier) {
          <li><strong>{{ tierLabels[tier] }}</strong>: {{ count(r.techniqueBadgeThresholds[tier], 'rețetă', 'rețete') }}</li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; max-width: 760px; margin: 0 auto; }
    .lead { font: var(--mat-sys-body-large); }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--mat-sys-outline-variant); vertical-align: top; }
    th { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    .num { text-align: right; white-space: nowrap; }
    tr.soon td { color: var(--mat-sys-on-surface-variant); }
    .rules li, .tiers li { margin-bottom: 8px; }
  `,
})
export class PointsPage {
  private readonly api = inject(GamificationApi);
  protected readonly rules = rxResource({ stream: () => this.api.rules() });

  protected readonly tiers = TIERS;
  protected readonly tierLabels = BADGE_TIER_LABELS;
  protected readonly count = countText;
  protected readonly pts = pointsText;
  protected readonly signed = signedPoints;

  /** Rândurile tabelului de puncte; „în curând” = funcționalități din sprinturile următoare. */
  protected readonly pointRows = computed(() => {
    if (!this.rules.hasValue()) return [];
    const p = this.rules.value().points;
    const { EASY, MEDIUM, HARD } = p.cookedRecipe;
    return [
      { action: '„Am gătit-o”, rețetă ușoară / medie / grea', who: 'cel care a gătit', points: `+${EASY} / +${MEDIUM} / +${HARD}`, soon: false },
      { action: 'Cineva ți-a gătit rețeta cu succes', who: 'autorul rețetei', points: signedPoints(p.recipeCookedByOther), soon: false },
      { action: 'Răspunsul tău a fost marcat „sfat util” de autor', who: 'cel care a dat sfatul', points: signedPoints(p.usefulTip), soon: false },
      { action: 'Participare la o provocare', who: 'participantul', points: signedPoints(p.challengeParticipation), soon: true },
      { action: 'Câștigător al unei provocări', who: 'câștigătorul', points: signedPoints(p.challengeWin), soon: true },
      { action: 'Apreciere primită', who: 'autorul rețetei', points: signedPoints(p.likeReceived), soon: true },
    ];
  });
}
