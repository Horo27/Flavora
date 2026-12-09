import { afterNextRender, Component, ElementRef, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { GamificationApi } from '../../core/api/gamification.api';
import { HelpApi } from '../../core/api/help.api';
import type { HelpAnswer, HelpRequest } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/errors';
import { ReportMenu } from '../../shared/report-menu';
import { usefulTipMessage } from '../../shared/gamification';
import { formatDate } from '../../shared/labels';

const ANSWER_MIN = 3;
const ANSWER_MAX = 2000; // ca în server (help/schemas.ts)

/** O cerere de ajutor (U10), cu răspunsurile ei și butonul „Marchează ca sfat util” pentru autorul rețetei (U11). */
@Component({
  selector: 'app-help-request-card',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, ReportMenu],
  template: `
    @let r = request();
    <article class="request" [class.highlight]="highlighted()">
      <div class="meta-row">
        <p class="meta">
          <a [routerLink]="['/u', r.author.username]">{{ r.author.displayName }}</a> · {{ date(r.createdAt) }}
          @if (r.fromFailedCook) {
            <span class="tag">Nu i-a ieșit</span>
          }
        </p>
        <app-report-menu targetType="HELP_REQUEST" [targetId]="r.id" [authorId]="r.author.id" [share]="share()" />
      </div>
      @if (r.photoUrl) {
        <img class="photo" [src]="r.photoUrl" alt="Poza atașată la cerere" loading="lazy" />
      }
      <p class="description">{{ r.description }}</p>

      @if (r.answers.length) {
        <ul class="answers">
          @for (a of r.answers; track a.id) {
            <li [class.useful]="a.isUsefulTip">
              @if (a.isUsefulTip) {
                <p class="useful-label"><mat-icon inline>lightbulb</mat-icon> Sfat util</p>
              }
              <p class="text">{{ a.text }}</p>
              <div class="meta-row">
                <p class="meta">
                  <a [routerLink]="['/u', a.author.username]">{{ a.author.displayName }}</a> · {{ a.author.rankLabel }} · {{ date(a.createdAt) }}
                </p>
                <app-report-menu targetType="HELP_ANSWER" [targetId]="a.id" [authorId]="a.author.id" [share]="share()" />
              </div>
              @if (recipeIsMine() && !a.isUsefulTip && a.author.id !== auth.user()?.id) {
                <button mat-stroked-button class="mark" (click)="markUseful(a)" [disabled]="busy()">
                  <mat-icon>lightbulb</mat-icon> Marchează ca sfat util
                </button>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="muted">Niciun răspuns încă.</p>
      }

      @if (!auth.isLoggedIn()) {
        <a mat-button [routerLink]="['/login']" [queryParams]="{ returnUrl: router.url }">Intră în cont ca să răspunzi</a>
      } @else if (canWrite()) {
        <form class="answer-form" [formGroup]="answerForm" (ngSubmit)="sendAnswer()">
          <mat-form-field>
            <mat-label>Răspunsul tău</mat-label>
            <textarea matInput formControlName="text" rows="2" [maxlength]="answerMax" placeholder="Ce ai încerca în locul lui?"></textarea>
          </mat-form-field>
          @if (answerError()) {
            <p class="error-text" role="alert">{{ answerError() }}</p>
          }
          <button mat-flat-button type="submit" [disabled]="busy()">Răspunde</button>
        </form>
      }
    </article>
  `,
  styles: `
    .request { padding: 16px; border-radius: 16px; background: var(--mat-sys-surface-container-low); }
    .request.highlight { outline: 2px solid var(--mat-sys-primary); }
    .meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .meta { margin: 0; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .tag { margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container); }
    .photo { display: block; max-width: 100%; max-height: 280px; margin-top: 12px; border-radius: 12px; object-fit: cover; }
    .description { white-space: pre-line; margin: 12px 0; }
    .answers { list-style: none; padding: 0; margin: 0 0 12px; display: flex; flex-direction: column; gap: 8px; }
    .answers li { padding: 12px; border-radius: 12px; background: var(--mat-sys-surface); }
    .answers li.useful { background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); }
    .useful-label { margin: 0 0 4px; font: var(--mat-sys-label-large); }
    .text { margin: 0 0 4px; white-space: pre-line; }
    .mark { margin-top: 8px; min-height: 44px; }
    .answer-form { display: flex; flex-direction: column; align-items: flex-start; }
    .answer-form mat-form-field { width: 100%; }
    .answer-form button { min-height: 44px; }
  `,
})
export class HelpRequestCard {
  private readonly api = inject(HelpApi);
  private readonly snack = inject(MatSnackBar);
  private readonly rules = toSignal(inject(GamificationApi).rules());
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);

  readonly request = input.required<HelpRequest>();
  /** token-ul rețetelor „doar cu link”, pentru raportare */
  readonly share = input<string>();
  /** utilizatorul curent e autorul rețetei: poate marca sfaturi utile */
  readonly recipeIsMine = input(false);
  /** poate scrie pe rețetă (publică sau a lui) */
  readonly canWrite = input(false);
  /** cererea tocmai creată dintr-un „Nu a ieșit”: evidențiată și adusă în vizor */
  readonly highlighted = input(false);
  /** după un răspuns sau o marcare: lista și rețeta (sfaturile fixate) se reîncarcă */
  readonly changed = output<void>();

  protected readonly date = formatDate;
  protected readonly answerMax = ANSWER_MAX;
  protected readonly answerText = new FormControl('', { nonNullable: true });
  /** [formGroup] e necesar ca (ngSubmit) să funcționeze; altfel browserul trimite formularul și reîncarcă pagina */
  protected readonly answerForm = new FormGroup({ text: this.answerText });
  protected readonly answerError = signal('');
  protected readonly busy = signal(false);

  constructor() {
    const host = inject(ElementRef<HTMLElement>);
    afterNextRender(() => {
      if (this.highlighted()) host.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  protected sendAnswer() {
    const text = this.answerText.value.trim();
    if (text.length < ANSWER_MIN) return this.answerError.set(`Răspunsul trebuie să aibă cel puțin ${ANSWER_MIN} caractere`);
    this.answerError.set('');
    this.busy.set(true);
    this.api.answer(this.request().id, text).subscribe({
      next: () => {
        this.busy.set(false);
        this.answerText.reset();
        this.snack.open('Răspunsul a fost publicat', undefined, { duration: 3000 });
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.answerError.set(apiErrorMessage(err));
      },
    });
  }

  protected markUseful(answer: HelpAnswer) {
    const ok = confirm(
      `Marchezi răspunsul lui ${answer.author.displayName} ca sfat util? Va fi fixat sus pe rețetă. Marcarea nu se poate anula.`,
    );
    if (!ok) return;
    this.busy.set(true);
    this.api.markUseful(answer.id).subscribe({
      next: (result) => {
        this.busy.set(false);
        const limit = this.rules()?.limits.usefulTipsSamePairPerMonth;
        this.snack.open(usefulTipMessage(result, answer.author.displayName, limit), 'OK', { duration: 8000 });
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.snack.open(apiErrorMessage(err), 'OK');
      },
    });
  }
}
