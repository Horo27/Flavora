import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { UsefulTip } from '../../core/api/models';

/** Sfaturile utile fixate sus pe rețetă (U11), marcate de autor din tabul Ajutor. */
@Component({
  selector: 'app-useful-tips',
  imports: [RouterLink, MatIconModule],
  template: `
    <aside class="tips" aria-label="Sfaturi utile">
      @for (t of tips(); track t.id) {
        <p class="tip">
          <mat-icon aria-hidden="true">lightbulb</mat-icon>
          <span>
            <strong>Sfat util de la <a [routerLink]="['/u', t.author.username]">{{ t.author.displayName }}</a>:</strong>
            {{ t.text }}
          </span>
        </p>
      }
      <a class="more" [routerLink]="[]" [queryParams]="{ tab: 'ajutor' }" queryParamsHandling="merge">Vezi discuțiile din Ajutor</a>
    </aside>
  `,
  styles: `
    .tips { margin: 16px 0; padding: 12px 16px; border-radius: 16px; background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); }
    .tip { display: flex; gap: 8px; margin: 0 0 8px; white-space: pre-line; }
    .tip mat-icon { flex-shrink: 0; }
    .tips a { color: inherit; }
    .more { display: inline-block; font: var(--mat-sys-label-large); padding: 8px 0; }
  `,
})
export class UsefulTips {
  readonly tips = input.required<UsefulTip[]>();
}
