import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { NotificationBell } from './features/notifications/notification-bell';

/**
 * Shell-ul aplicației: bară sus pe desktop, navigare jos pe telefon (Q2).
 * Linkurile: Acasă, Caută, Publică, Profil – ca în scenariile de utilizare; Moderare doar pentru Influenceri și administratori, Admin doar pentru administratori.
 * Clopoțelul notificărilor (U15) stă în bara de sus, vizibilă și pe telefon, ca navigarea de jos să nu aibă 7 linkuri.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule, MatIconModule, MatMenuModule, NotificationBell],
  template: `
    <header class="topbar">
      <a routerLink="/" class="logo">Flavora</a>
      <nav class="desktop-nav">
        @for (link of links(); track link.path) {
          <a mat-button [routerLink]="link.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: link.exact }">
            <mat-icon>{{ link.icon }}</mat-icon> {{ link.label }}
          </a>
        }
      </nav>
      @if (auth.user(); as user) {
        <app-notification-bell />
        <button mat-icon-button [matMenuTriggerFor]="menu" aria-label="Meniul contului">
          @if (user.avatarUrl) {
            <img class="avatar" [src]="user.avatarUrl" alt="" />
          } @else {
            <mat-icon>account_circle</mat-icon>
          }
        </button>
        <mat-menu #menu="matMenu">
          <a mat-menu-item [routerLink]="['/u', user.username]"><mat-icon>person</mat-icon> Profilul meu</a>
          <a mat-menu-item routerLink="/notificari"><mat-icon>notifications</mat-icon> Notificări</a>
          <a mat-menu-item routerLink="/settings"><mat-icon>settings</mat-icon> Setări cont</a>
          <button mat-menu-item (click)="auth.logout()"><mat-icon>logout</mat-icon> Ieșire</button>
        </mat-menu>
      } @else {
        <a mat-flat-button routerLink="/login">Intră în cont</a>
      }
    </header>

    <main>
      <router-outlet />
    </main>

    <nav class="bottom-nav" aria-label="Navigare principală">
      @for (link of links(); track link.path) {
        <a [routerLink]="link.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: link.exact }">
          <mat-icon>{{ link.icon }}</mat-icon>
          <span>{{ link.label }}</span>
        </a>
      }
    </nav>
  `,
  styleUrl: './app.scss',
})
export class App {
  protected readonly auth = inject(AuthService);

  protected readonly links = computed(() => {
    const user = this.auth.user();
    return [
      { path: '/', label: 'Acasă', icon: 'home', exact: true },
      { path: '/search', label: 'Caută', icon: 'search', exact: false },
      { path: '/recipes/new', label: 'Publică', icon: 'add_circle', exact: true },
      ...(this.auth.isStaff() ? [{ path: '/moderare', label: 'Moderare', icon: 'gavel', exact: false }] : []),
      ...(user?.role === 'ADMIN' ? [{ path: '/admin', label: 'Admin', icon: 'admin_panel_settings', exact: false }] : []),
      user
        ? { path: `/u/${user.username}`, label: 'Profil', icon: 'person', exact: false }
        : { path: '/login', label: 'Cont', icon: 'login', exact: false },
    ];
  });
}
