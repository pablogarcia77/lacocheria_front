import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApiService, apiError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Family, Plan, UserAccount } from '../core/models';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  template: `
    <div class="space-y-8">
      <div class="flex flex-wrap justify-between items-end gap-4"><div><div class="eyebrow mb-3">Panel principal / Resumen</div><h1 class="page-title">Un lugar para <em class="text-moss">acompañar.</em></h1><p class="text-[#7e9084] text-sm mt-4 max-w-xl">Organizá la cobertura de cada familia, los planes y los cobros desde un solo lugar.</p></div><div class="text-right"><div class="text-[.67rem] tracking-[.16em] uppercase text-[#88988c]">Hoy</div><div class="font-display text-xl mt-1">{{ today }}</div></div></div>
      <section class="relative overflow-hidden rounded-[1.1rem] bg-deep p-7 sm:p-9 text-white flex flex-wrap gap-7 items-end justify-between">
        <div class="absolute -right-10 -top-28 h-72 w-72 rounded-full border border-sage/20 pointer-events-none"></div><div class="absolute -right-2 -top-16 h-52 w-52 rounded-full border border-sage/20 pointer-events-none"></div>
        <div class="relative"><div class="uppercase tracking-[.27em] text-[.64rem] text-gold mb-3 font-bold">La Cochería · Jujuy</div><h2 class="font-display text-[1.8rem] sm:text-[2.4rem] leading-tight">Cada familia, una historia.<br><em class="text-sage">Cada detalle importa.</em></h2><p class="text-white/50 text-xs mt-4">Tu espacio de trabajo está listo para comenzar.</p></div>
        @if (auth.can(['ADMINISTRADOR', 'VENDEDOR'])) {<a routerLink="/familias" class="btn-primary relative !bg-gold !border-gold !text-deep hover:!bg-[#d8b889]">+ Nuevo grupo familiar</a>}
      </section>
      @if (error()) { <div class="alert-error" role="alert">{{ error() }} <button type="button" (click)="load()" class="underline ml-2">Reintentar</button></div> }
      <section class="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <a routerLink="/familias" class="panel p-6 hover:border-sage transition-colors block no-underline text-ink"><div class="flex justify-between items-start"><span class="eyebrow">Grupos familiares</span><span class="text-moss">↗</span></div><div class="font-display text-[2.7rem] leading-none mt-6">{{ loading() ? '—' : families().length }}</div><div class="text-xs text-[#8b9b8e] mt-3">Familias registradas</div></a>
        <a routerLink="/planes" class="panel p-6 hover:border-sage transition-colors block no-underline text-ink"><div class="flex justify-between items-start"><span class="eyebrow">Coberturas</span><span class="text-moss">↗</span></div><div class="font-display text-[2.7rem] leading-none mt-6">{{ loading() ? '—' : plans().length }}</div><div class="text-xs text-[#8b9b8e] mt-3">Planes activos</div></a>
        @if (auth.can(['ADMINISTRADOR'])) { <a routerLink="/usuarios" class="panel p-6 hover:border-sage transition-colors block no-underline text-ink"><div class="flex justify-between items-start"><span class="eyebrow">Equipo</span><span class="text-moss">↗</span></div><div class="font-display text-[2.7rem] leading-none mt-6">{{ loading() ? '—' : users().length }}</div><div class="text-xs text-[#8b9b8e] mt-3">Usuarios habilitados</div></a> }
        @else {<a routerLink="/cuotas" class="panel p-6 hover:border-sage transition-colors block no-underline text-ink"><div class="flex justify-between items-start"><span class="eyebrow">Cobranzas</span><span class="text-moss">↗</span></div><div class="font-display text-[2.4rem] leading-none mt-6">Cuotas</div><div class="text-xs text-[#8b9b8e] mt-3">Consultar por grupo familiar</div></a>}
      </section>
      <div class="grid xl:grid-cols-[1.35fr_.65fr] gap-5">
        <section class="panel overflow-hidden"><div class="px-6 py-5 border-b border-[#e8eee6] flex justify-between items-center"><div><span class="eyebrow">Actividad</span><h3 class="font-display text-xl mt-1">Grupos registrados</h3></div><a routerLink="/familias" class="text-xs text-moss font-bold hover:underline">Ver todos →</a></div>
          @if (families().length) { @for (family of families().slice(-4).reverse(); track family.id) {<div class="flex items-center justify-between border-b border-[#eef0eb] last:border-0 px-6 py-4"><div class="flex items-center gap-3"><span class="w-9 h-9 bg-[#edf4ed] text-moss rounded-full grid place-items-center font-display">{{ titular(family).charAt(0) }}</span><div><div class="text-sm font-semibold">{{ titular(family) }}</div><div class="text-[.7rem] text-[#8a9c90]">Grupo #{{ family.id }} · {{ family.members.length }} integrante(s)</div></div></div><span class="text-[.7rem] text-moss">{{ planName(family.planId) }}</span></div>} }
          @else {<div class="p-7 text-xs text-[#8b9d8f]">{{ loading() ? 'Cargando grupos…' : 'Todavía no hay grupos registrados.' }}</div>}
        </section>
        <section class="panel p-6"><span class="eyebrow">Accesos rápidos</span><h3 class="font-display text-xl mt-1 mb-6">Seguir trabajando</h3><div class="space-y-3">
          <a routerLink="/planes" class="flex justify-between p-3 rounded-lg bg-[#f6f8f4] text-sm hover:bg-[#ebf2e9] transition-colors">Explorar planes <span>↗</span></a>
          <a routerLink="/familias" class="flex justify-between p-3 rounded-lg bg-[#f6f8f4] text-sm hover:bg-[#ebf2e9] transition-colors">Consultar asociados <span>↗</span></a>
          <a routerLink="/cuotas" class="flex justify-between p-3 rounded-lg bg-[#f6f8f4] text-sm hover:bg-[#ebf2e9] transition-colors">Ver cuotas y pagos <span>↗</span></a>
        </div><div class="mt-7 pt-5 border-t border-[#e7eee5] text-xs text-[#91a098] leading-relaxed">Guardia disponible las 24 horas. Estamos para acompañar a cada familia.</div></section>
      </div>
    </div>
  `,
})
export class DashboardPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  readonly families = signal<Family[]>([]);
  readonly plans = signal<Plan[]>([]);
  readonly users = signal<UserAccount[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly today = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  ngOnInit(): void { this.load(); }
  load(): void {
    this.loading.set(true);
    this.error.set('');
    const requests = {
      families: this.api.get<Family[]>('/families'),
      plans: this.api.get<Plan[]>('/plans'),
      ...(this.auth.can(['ADMINISTRADOR']) ? { users: this.api.get<UserAccount[]>('/users') } : {}),
    };
    forkJoin(requests).subscribe({
      next: data => {
        this.families.set(data.families);
        this.plans.set(data.plans);
        this.users.set('users' in data ? data.users as UserAccount[] : []);
        this.loading.set(false);
      },
      error: err => { this.error.set(apiError(err)); this.loading.set(false); },
    });
  }
  titular(family: Family): string { return family.members.find(member => member.relationship === 'TITULAR')?.name || 'Sin titular'; }
  planName(id: number): string { return this.plans().find(plan => plan.id === id)?.name || `Plan #${id}`; }
}
