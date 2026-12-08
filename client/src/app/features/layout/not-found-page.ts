import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, MatButtonModule],
  template: `
    <div class="empty-state">
      <h1>Pagina nu există</h1>
      <p>Poate rețeta a fost ștearsă sau linkul este greșit.</p>
      <a mat-flat-button routerLink="/">Înapoi acasă</a>
    </div>
  `,
})
export class NotFoundPage {}
