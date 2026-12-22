import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { Role } from '../core/models';
import { IconComponent, IconName } from '../shared/icon.component';

interface NavigationItem { label: string; path: string; icon: IconName; roles?: Role[]; }

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <div class="min-h-screen bg-ivory lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside class="bg-deep text-white flex flex-col lg:sticky lg:top-0 lg:h-screen min-h-[76px]">
        <div class="flex items-center justify-between px-6 py-6 border-b border-white/10">
          <a routerLink="/dashboard" class="flex items-center gap-3 text-white no-underline" (click)="menuOpen.set(false)"><span class="w-9 h-9 rounded-full border border-gold/70 text-gold font-display text-lg italic grid place-items-center">LC</span><span class="tracking-[.17em] text-[.66rem] uppercase font-semibold leading-5">La Cochería<br><span class="text-sage/70 tracking-[.25em] text-[.58rem]">Administración</span></span></a>
          <button type="button" class="lg:hidden text-white text-2xl" aria-label="Abrir menú" (click)="menuOpen.update(value => !value)">☰</button>
        </div>
        <nav class="px-4 pt-8 flex-1 lg:block" aria-label="Navegación principal" [class.hidden]="!menuOpen()">
          <div class="text-[.62rem] text-white/35 uppercase tracking-[.23em] px-4 mb-4">Espacio de trabajo</div>
          @for (item of navigation; track item.path) {
            @if (!item.roles || auth.can(item.roles)) {
              <a [routerLink]="item.path" routerLinkActive="!bg-white/10 !text-white border-l-2 !border-gold" [routerLinkActiveOptions]="{ exact: item.path === '/dashboard' }" (click)="menuOpen.set(false)" class="flex items-center gap-3 rounded-r-md border-l-2 border-transparent text-white/65 hover:text-white hover:bg-white/5 px-4 py-3.5 text-sm transition-colors mb-1 no-underline"><app-icon [name]="item.icon" class="text-gold/80" /><span>{{ item.label }}</span></a>
            }
          }
        </nav>
        <div class="px-6 py-5 border-t border-white/10 hidden lg:block">
          <div class="uppercase text-gold text-[.62rem] tracking-[.2em] font-bold mb-2">Siempre cerca</div>
          <a href="tel:+543884166272" class="text-white/65 text-xs hover:text-white">Guardia 24 hs · 388 416 6272</a>
        </div>
      </aside>
      <div class="min-w-0">
        <header class="h-[76px] px-5 sm:px-9 flex items-center justify-between border-b border-[#e8ebe4] bg-white/85">
          <div class="text-[.72rem] text-[#84958b] tracking-wide hidden sm:block">LA COCHERÍA <span class="mx-2 text-gold">/</span> SISTEMA DE GESTIÓN</div>
          <div class="flex items-center gap-4 ml-auto"><div class="text-right leading-tight"><div class="text-xs font-semibold">{{ auth.session()?.username }}</div><div class="text-[.65rem] text-[#7e9085] mt-1">{{ roleLabel(auth.session()?.role) }}</div></div><div class="rounded-full bg-[#e8f0e9] text-moss w-9 h-9 grid place-items-center font-display uppercase">{{ auth.session()?.username?.charAt(0) }}</div><button (click)="auth.logout()" class="text-[.7rem] text-[#8b9b90] hover:text-ink border-l border-[#e1e8df] pl-4" type="button">Salir</button></div>
        </header>
        <main class="max-w-[1500px] mx-auto px-5 sm:px-9 py-8 sm:py-11"><router-outlet /></main>
        <footer class="px-9 pb-7 text-[.68rem] text-[#9baa9e] flex justify-between gap-3"><span>© La Cochería SRL · Gestión interna</span><span>San Salvador de Jujuy</span></footer>
      </div>
    </div>
  `,
})
export class ShellPage {
  readonly auth = inject(AuthService);
  readonly menuOpen = signal(false);
  readonly navigation: NavigationItem[] = [
    { label: 'Resumen', path: '/dashboard', icon: 'layout-dashboard' },
    { label: 'Planes y beneficios', path: '/planes', icon: 'shield-check' },
    { label: 'Grupos familiares', path: '/familias', icon: 'users' },
    { label: 'Cuotas y pagos', path: '/cuotas', icon: 'receipt' },
    { label: 'Usuarios y roles', path: '/usuarios', icon: 'user-cog', roles: ['ADMINISTRADOR'] },
  ];
  roleLabel(role: Role | undefined): string {
    return { ADMINISTRADOR: 'Administrador', CONTADOR: 'Contador', VENDEDOR: 'Vendedor', COBRADOR: 'Cobrador' }[role || 'VENDEDOR'];
  }
}
