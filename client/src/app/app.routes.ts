import { Routes } from '@angular/router';
import { authGuard, guestGuard, ownProfileRedirect, roleGuard } from './core/auth/auth.guards';

// Componentele se încarcă la cerere (lazy), ca pagina inițială să fie mică pe date mobile (Q6).
export const routes: Routes = [
  { path: '', title: 'Flavora', loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage) },
  { path: 'search', title: 'Caută – Flavora', loadComponent: () => import('./features/search/search-page').then((m) => m.SearchPage) },
  { path: 'login', title: 'Intră în cont – Flavora', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage) },
  { path: 'register', title: 'Cont nou – Flavora', canActivate: [guestGuard], loadComponent: () => import('./features/auth/register-page').then((m) => m.RegisterPage) },
  { path: 'recipes/new', title: 'Publică o rețetă – Flavora', canActivate: [authGuard], loadComponent: () => import('./features/recipes/recipe-form-page').then((m) => m.RecipeFormPage) },
  { path: 'recipes/:id/edit', title: 'Editează rețeta – Flavora', canActivate: [authGuard], loadComponent: () => import('./features/recipes/recipe-form-page').then((m) => m.RecipeFormPage) },
  { path: 'recipes/:id', title: 'Rețetă – Flavora', loadComponent: () => import('./features/recipes/recipe-detail-page').then((m) => m.RecipeDetailPage) },
  { path: 'u/:username', title: 'Profil – Flavora', loadComponent: () => import('./features/profile/profile-page').then((m) => m.ProfilePage) },
  { path: 'colectii/:id', title: 'Colecție – Flavora', canActivate: [authGuard], loadComponent: () => import('./features/collections/collection-page').then((m) => m.CollectionPage) },
  { path: 'notificari', title: 'Notificări – Flavora', canActivate: [authGuard], loadComponent: () => import('./features/notifications/notifications-page').then((m) => m.NotificationsPage) },
  // linkul din notificările de insignă și rang: /profil?tab=progres → /u/<username>?tab=progres
  { path: 'profil', canActivate: [authGuard, ownProfileRedirect], children: [] },
  { path: 'puncte', title: 'Cum funcționează punctele – Flavora', loadComponent: () => import('./features/gamification/points-page').then((m) => m.PointsPage) },
  { path: 'moderare', title: 'Moderare – Flavora', canActivate: [authGuard, roleGuard('INFLUENCER', 'ADMIN')], loadComponent: () => import('./features/moderation/moderation-page').then((m) => m.ModerationPage) },
  { path: 'admin', title: 'Administrare – Flavora', canActivate: [authGuard, roleGuard('ADMIN')], loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage) },
  { path: 'settings', title: 'Setări cont – Flavora', canActivate: [authGuard], loadComponent: () => import('./features/profile/settings-page').then((m) => m.SettingsPage) },
  { path: '**', title: 'Pagina nu există – Flavora', loadComponent: () => import('./features/layout/not-found-page').then((m) => m.NotFoundPage) },
];
