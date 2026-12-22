import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApiService, apiError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Family, Plan, UserAccount } from '../core/models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5 pb-8">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="eyebrow">Panel principal · Resumen</p>
          <h1 class="page-title mt-1">Resumen operativo</h1>
          <p class="mt-2 text-sm text-slate-600">Familias, coberturas y atención del día en un solo lugar.</p>
        </div>
        <p class="text-xs text-slate-600">Hoy · <span class="font-semibold text-ink">{{ today }}</span></p>
      </header>

      <section class="relative flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-[1.1rem] bg-deep px-5 py-5 text-white sm:px-7 sm:py-6">
        <div class="pointer-events-none absolute -right-12 -top-24 h-52 w-52 rounded-full border border-sage/20" aria-hidden="true"></div>
        <div class="relative flex items-center gap-4">
          <span class="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-gold/70 font-display text-xl italic text-gold" aria-hidden="true">LC</span>
          <div>
            <p class="text-[.65rem] font-bold uppercase tracking-[.22em] text-gold">La Cochería · Jujuy</p>
            <h2 class="mt-1 font-display text-xl leading-tight sm:text-2xl">Cada familia, una historia. <em class="text-sage">Cada detalle importa.</em></h2>
          </div>
        </div>
        <div class="relative flex w-full flex-wrap gap-2 sm:w-auto">
          @if (auth.can(['ADMINISTRADOR', 'VENDEDOR'])) {
            <a routerLink="/familias" [queryParams]="{ action: 'create' }" class="btn-primary !border-gold !bg-gold !text-deep hover:!bg-[#d8b889]">+ Nuevo grupo familiar</a>
          }
          <a routerLink="/cuotas" class="btn-outline !border-white/40 !bg-transparent !text-white hover:!bg-white/10">Ir a caja · Cuotas y pagos →</a>
        </div>
      </section>

      @if (error()) {
        <div class="alert-error" role="alert">{{ error() }} <button type="button" (click)="load()" class="ml-2 underline">Reintentar</button></div>
      }

      <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores operativos">
        <a routerLink="/familias" class="panel block p-5 text-ink transition-colors hover:border-sage focus-visible:outline-2 focus-visible:outline-moss">
          <div class="flex items-start justify-between gap-2"><span class="eyebrow">Familias registradas</span><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf4ed] text-moss"><app-icon name="users" /></span></div>
          <strong class="mt-4 block font-display text-[2.4rem] font-normal leading-none tabular-nums">{{ loading() || error() ? '—' : families().length }}</strong>
          <span class="mt-2 block text-xs text-slate-600">Consultar padrón</span>
        </a>
        <a routerLink="/planes" class="panel block p-5 text-ink transition-colors hover:border-sage focus-visible:outline-2 focus-visible:outline-moss">
          <div class="flex items-start justify-between gap-2"><span class="eyebrow">Planes activos</span><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf4ed] text-moss"><app-icon name="shield-check" /></span></div>
          <strong class="mt-4 block font-display text-[2.4rem] font-normal leading-none tabular-nums">{{ loading() || error() ? '—' : plans().length }}</strong>
          <span class="mt-2 block text-xs text-slate-600">Explorar coberturas</span>
        </a>
        @if (auth.can(['ADMINISTRADOR'])) {
          <a routerLink="/usuarios" class="panel block p-5 text-ink transition-colors hover:border-sage focus-visible:outline-2 focus-visible:outline-moss">
            <div class="flex items-start justify-between gap-2"><span class="eyebrow">Usuarios habilitados</span><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf4ed] text-moss"><app-icon name="user-check" /></span></div>
            <strong class="mt-4 block font-display text-[2.4rem] font-normal leading-none tabular-nums">{{ loading() || error() ? '—' : activeUsers() }}</strong>
            <span class="mt-2 block text-xs text-slate-600">Gestionar accesos</span>
          </a>
        }
        <a routerLink="/familias" class="panel block p-5 text-ink transition-colors hover:border-sage focus-visible:outline-2 focus-visible:outline-moss">
          <div class="flex items-start justify-between gap-2"><span class="eyebrow">Sin elección funeraria</span><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-800"><app-icon name="alert-circle" /></span></div>
          <strong class="mt-4 block font-display text-[2.4rem] font-normal leading-none tabular-nums" [class.text-amber-800]="!loading() && !error() && pendingCount() > 0">{{ loading() || error() ? '—' : pendingCount() }}</strong>
          <span class="mt-2 block text-xs text-slate-600">Grupos por completar</span>
        </a>
      </section>

      <div class="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,.6fr)]">
        <section class="panel min-w-0 overflow-hidden" aria-label="Actividad de grupos">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8eee6] px-5 py-4 sm:px-6">
            <div><p class="eyebrow">Actividad</p><h2 class="mt-1 font-display text-xl">Grupos familiares</h2></div>
            <a routerLink="/familias" class="text-xs font-bold text-moss hover:underline">Ver todos →</a>
          </div>
          <div class="flex flex-wrap gap-2 border-b border-[#e8eee6] px-5 py-3 sm:px-6" aria-label="Vista de actividad">
            <button type="button" (click)="activity.set('registered')" [attr.aria-pressed]="activity() === 'registered'"
              class="rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-moss"
              [class.bg-[#edf4ed]]="activity() === 'registered'" [class.text-moss]="activity() === 'registered'">Grupos registrados</button>
            <button type="button" (click)="activity.set('pending')" [attr.aria-pressed]="activity() === 'pending'"
              class="rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-moss"
              [class.bg-[#edf4ed]]="activity() === 'pending'" [class.text-moss]="activity() === 'pending'">Atención pendiente@if (!loading() && !error()) { · {{ pendingCount() }}}</button>
          </div>
          @if (loading()) {
            <p class="px-5 py-6 text-sm text-slate-600" role="status">Cargando grupos…</p>
          } @else if (error()) {
            <p class="px-5 py-6 text-sm text-slate-600">No se pudo cargar la actividad.</p>
          } @else if (visibleActivity().length) {
            @for (family of visibleActivity(); track family.id) {
              <article class="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef0eb] px-5 py-4 last:border-0 sm:px-6">
                <div class="flex min-w-0 items-center gap-3">
                  <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#edf4ed] font-display text-moss" aria-hidden="true">{{ titular(family).charAt(0) }}</span>
                  <div class="min-w-0">
                    <h3 class="truncate text-sm font-semibold">{{ titular(family) }}</h3>
                    <p class="text-xs text-slate-600">Grupo #{{ family.id }} · {{ family.members.length }} {{ family.members.length === 1 ? 'integrante' : 'integrantes' }}</p>
                    <p class="text-xs text-moss">{{ planName(family.planId) }}</p>
                  </div>
                </div>
                <div class="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
                  <a routerLink="/familias" [queryParams]="{ familyId: family.id }" class="text-moss hover:underline">Ver grupo</a>
                  <a routerLink="/cuotas" [queryParams]="{ familyId: family.id }" class="text-moss hover:underline">Ir a cobrar</a>
                </div>
              </article>
            }
          } @else {
            <p class="px-5 py-6 text-sm text-slate-600">{{ activity() === 'pending' ? 'No hay grupos sin elección funeraria.' : 'Todavía no hay grupos registrados.' }}</p>
          }
        </section>

        <section class="panel p-5 sm:p-6" aria-label="Accesos rápidos">
          <p class="eyebrow">Accesos rápidos</p>
          <h2 class="mb-5 mt-1 font-display text-xl">Seguir trabajando</h2>
          <nav class="space-y-2" aria-label="Seguir trabajando">
            <a routerLink="/cuotas" class="flex items-center justify-between gap-2 rounded-lg bg-[#edf4ed] p-3 text-sm font-semibold text-moss transition-colors hover:bg-[#dceadd] focus-visible:outline-2 focus-visible:outline-moss"><span class="flex items-center gap-3"><app-icon name="wallet" />Ir a caja</span><span aria-hidden="true">↗</span></a>
            <a routerLink="/familias" class="flex items-center justify-between gap-2 rounded-lg bg-[#f6f8f4] p-3 text-sm text-ink transition-colors hover:bg-[#ebf2e9] focus-visible:outline-2 focus-visible:outline-moss"><span class="flex items-center gap-3"><app-icon name="users" />Consultar asociados</span><span aria-hidden="true">↗</span></a>
            <a routerLink="/planes" class="flex items-center justify-between gap-2 rounded-lg bg-[#f6f8f4] p-3 text-sm text-ink transition-colors hover:bg-[#ebf2e9] focus-visible:outline-2 focus-visible:outline-moss"><span class="flex items-center gap-3"><app-icon name="layers" />Explorar planes</span><span aria-hidden="true">↗</span></a>
            @if (auth.can(['ADMINISTRADOR'])) {
              <a routerLink="/usuarios" class="flex items-center justify-between gap-2 rounded-lg bg-[#f6f8f4] p-3 text-sm text-ink transition-colors hover:bg-[#ebf2e9] focus-visible:outline-2 focus-visible:outline-moss"><span class="flex items-center gap-3"><app-icon name="user-cog" />Gestionar usuarios</span><span aria-hidden="true">↗</span></a>
            }
          </nav>
          <p class="mt-6 border-t border-[#e7eee5] pt-4 text-xs leading-relaxed text-slate-600">Guardia disponible las 24 horas. Estamos para acompañar a cada familia.</p>
        </section>
      </div>
    </div>
  `,
})
export class DashboardPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  readonly families = signal<Family[]>([]);
  readonly plans = signal<Plan[]>([]);
  readonly archivedPlans = signal<Plan[]>([]);
  readonly users = signal<UserAccount[]>([]);
  readonly activeUsers = computed(() => this.users().reduce((count, user) => count + Number(user.active), 0));
  readonly pendingCount = computed(() => this.families().reduce((count, family) => count + Number(family.funeralService === null), 0));
  readonly activity = signal<'registered' | 'pending'>('registered');
  readonly registeredFamilies = computed(() => [...this.families()].sort((a, b) => b.id - a.id));
  readonly visibleActivity = computed(() => (this.activity() === 'pending'
    ? this.registeredFamilies().filter(family => family.funeralService === null)
    : this.registeredFamilies()).slice(0, 4));
  readonly planNames = computed(() => new Map([...this.plans(), ...this.archivedPlans()].map(plan => [plan.id, plan.name])));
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
      archivedPlans: this.api.get<Plan[]>('/plans?active=false'),
    };
    forkJoin(requests).subscribe({
      next: data => {
        this.families.set(data.families);
        this.plans.set(data.plans);
        this.archivedPlans.set(data.archivedPlans);
        this.users.set('users' in data ? data.users as UserAccount[] : []);
        this.loading.set(false);
      },
      error: err => { this.error.set(apiError(err)); this.loading.set(false); },
    });
  }
  titular(family: Family): string { return family.members.find(member => member.relationship === 'TITULAR')?.name || 'Sin titular'; }
  planName(id: number): string { return this.planNames().get(id) || `Plan #${id}`; }
}
