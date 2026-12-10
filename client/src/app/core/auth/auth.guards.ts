import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { Role } from '../api/models';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return !auth.isLoggedIn() || inject(Router).createUrlTree(['/']);
};

/** Ex.: canActivate: [authGuard, roleGuard('ADMIN')] – pentru panourile din Sprint 4. */
export const roleGuard =
  (...roles: Role[]): CanActivateFn =>
  () => {
    const role = inject(AuthService).user()?.role;
    return (role && roles.includes(role)) || inject(Router).createUrlTree(['/']);
  };

/**
 * /profil → profilul propriu, cu aceiași parametri (ex. ?tab=progres). Notificările folosesc /profil,
 * ca linkul să rămână valid și după schimbarea numelui de utilizator.
 */
export const ownProfileRedirect: CanActivateFn = (route) => {
  const username = inject(AuthService).user()?.username;
  const router = inject(Router);
  return username ? router.createUrlTree(['/u', username], { queryParams: route.queryParams }) : router.createUrlTree(['/']);
};
