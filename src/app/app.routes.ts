import type { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { ShellPage } from './pages/shell.page';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login.page').then(module => module.LoginPage) },
  {
    path: '', component: ShellPage, canActivate: [authGuard], canActivateChild: [authGuard],
    children: [
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard.page').then(module => module.DashboardPage) },
      { path: 'planes', loadComponent: () => import('./features/plans/plans.page').then(module => module.PlansPage) },
      { path: 'familias', loadComponent: () => import('./features/families/families.page').then(module => module.FamiliesPage) },
      { path: 'cuotas', loadComponent: () => import('./features/billing/billing.page').then(module => module.BillingPage) },
      { path: 'usuarios', canActivate: [authGuard], data: { roles: ['ADMINISTRADOR'] },
        loadComponent: () => import('./features/users/users.page').then(module => module.UsersPage) },
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
