import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { ReportTarget } from '../core/api/models';
import { AuthService } from '../core/auth/auth.service';
import { REPORT_TARGET_LABELS } from './labels';
import { ReportDialog, type ReportDialogData } from './report-dialog';

/**
 * Meniul „⋮ → Raportează” (U16), pus lângă orice conținut al altcuiva. Nu apare pe conținutul propriu
 * și nici pentru vizitatorii neautentificați.
 */
@Component({
  selector: 'app-report-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule],
  template: `
    @if (visible()) {
      <button mat-icon-button [matMenuTriggerFor]="menu" [attr.aria-label]="'Mai multe pentru ' + targetLabel()">
        <mat-icon>more_vert</mat-icon>
      </button>
      <mat-menu #menu="matMenu">
        <button mat-menu-item (click)="open()"><mat-icon>flag</mat-icon> Raportează</button>
      </mat-menu>
    }
  `,
  styles: `:host { display: inline-block; }`,
})
export class ReportMenu {
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  readonly targetType = input.required<ReportTarget>();
  readonly targetId = input.required<string>();
  /** autorul conținutului (la USER, utilizatorul însuși): meniul nu apare pentru el */
  readonly authorId = input.required<string>();
  readonly share = input<string>();

  protected readonly targetLabel = computed(() => REPORT_TARGET_LABELS[this.targetType()]);
  protected readonly visible = computed(() => {
    const me = this.auth.user();
    return !!me && me.id !== this.authorId();
  });

  protected open() {
    this.dialog
      .open<ReportDialog, ReportDialogData, boolean>(ReportDialog, {
        data: { targetType: this.targetType(), targetId: this.targetId(), share: this.share() },
        width: '520px',
        maxWidth: '95vw',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .subscribe((sent) => {
        if (sent) this.snack.open('Mulțumim! Raportarea a ajuns la moderatori.', undefined, { duration: 4000 });
      });
  }
}
