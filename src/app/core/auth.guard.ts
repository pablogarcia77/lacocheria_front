import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

export const authGuard: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.authenticated()) return router.createUrlTree(['/login']);
  const roles = route.data['roles'] as Role[] | undefined;
  return roles && !auth.can(roles) ? router.createUrlTree(['/dashboard']) : true;
};
