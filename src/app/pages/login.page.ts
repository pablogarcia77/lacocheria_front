import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, apiError } from '../core/api.service';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main class="min-h-screen grid lg:grid-cols-[1.08fr_.92fr] bg-ivory">
      <section class="relative isolate overflow-hidden min-h-[300px] lg:min-h-screen flex flex-col justify-between px-8 py-8 md:px-14 md:py-12 bg-deep text-white">
        <div class="absolute inset-0 pointer-events-none opacity-75" style="background:radial-gradient(circle at 77% 45%, #315b50 0%, transparent 43%),radial-gradient(circle at 2% 100%, #263f3a 0%, transparent 48%)"></div>
        <svg class="absolute -right-32 top-12 h-[640px] w-[640px] opacity-25 pointer-events-none rotate-[-18deg]" viewBox="0 0 600 600" fill="none" aria-hidden="true">
          <circle cx="300" cy="300" r="202" stroke="#b3c9b5" stroke-width=".6"/><circle cx="300" cy="300" r="255" stroke="#b3c9b5" stroke-width=".5"/>
          <path d="M300 560V94M300 407C215 346 192 249 200 140c89 25 134 86 100 201M300 410c85-58 107-151 102-261-90 24-135 86-102 195" stroke="#cbd7c6" stroke-width="1.7"/>
          <path d="M300 455c-124-30-182-112-202-217 101 8 179 72 202 169m0 48c124-30 182-112 202-217-101 8-179 72-202 169" stroke="#cbd7c6" stroke-width="1.3"/>
          <path d="M300 256c-52-48-58-104 0-177 57 73 52 129 0 177Z" stroke="#cbd7c6" stroke-width="1.5"/>
        </svg>
        <div class="relative flex items-center gap-3"><div class="w-9 h-9 border border-gold/60 rounded-full grid place-items-center text-gold font-display text-2xl">L</div><span class="tracking-[.22em] text-[.7rem] uppercase font-semibold">La Cochería <span class="text-sage/80">SRL</span></span></div>
        <div class="relative max-w-xl pt-8 lg:pt-0">
          <span class="text-gold uppercase tracking-[.3em] text-[.65rem] font-bold">Gestión integral · Jujuy</span>
          <h1 class="font-display text-4xl sm:text-5xl xl:text-7xl leading-[1.06] mt-5 mb-5">Cuidamos cada <em class="text-sage font-normal">detalle.</em></h1>
          <p class="text-white/55 text-sm md:text-base max-w-md leading-relaxed">Un espacio para acompañar a las familias con organización, claridad y el compromiso de siempre.</p>
        </div>
        <div class="relative text-[.68rem] text-white/40 tracking-wide hidden lg:block">LA COCHERÍA SRL · SAN SALVADOR DE JUJUY</div>
      </section>
      <section class="flex items-center justify-center px-7 py-12 sm:px-14 bg-[#f8f8f4]">
        <div class="w-full max-w-[420px]">
          <div class="mb-10"><span class="eyebrow">Portal administrativo</span><h2 class="font-display text-4xl md:text-[3.1rem] mt-3 leading-tight text-ink">Bienvenido de nuevo</h2><p class="mt-4 text-sm text-[#718079]">Ingresá con las credenciales de tu equipo para continuar.</p></div>
          <form (ngSubmit)="submit()" class="space-y-5">
            <label class="field">Usuario<input name="username" [(ngModel)]="username" autocomplete="username" required placeholder="Tu usuario" /></label>
            <label class="field">Contraseña<input name="password" type="password" [(ngModel)]="password" autocomplete="current-password" required placeholder="Tu contraseña" /></label>
            @if (error()) { <p class="alert-error" role="alert">{{ error() }}</p> }
            <button type="submit" class="btn-primary w-full !min-h-[3.2rem] mt-2" [disabled]="busy() || !username.trim() || !password">{{ busy() ? 'Ingresando…' : 'Ingresar al sistema' }} <span aria-hidden="true">→</span></button>
          </form>
          <div class="border-t border-[#e0e6dc] mt-12 pt-6 flex items-center justify-between text-[.7rem] text-[#89968e]"><span>Acceso exclusivo para personal autorizado</span><span>Jujuy, Argentina</span></div>
          <p class="text-[.7rem] text-[#a1aba4] mt-3">API: {{ api.baseUrl }}</p>
        </div>
      </section>
    </main>
  `,
})
export class LoginPage {
  readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  username = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal('');

  submit(): void {
    if (!this.username.trim() || !this.password || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username.trim(), this.password).subscribe({
      next: () => void this.router.navigateByUrl('/dashboard'),
      error: err => { this.error.set(apiError(err)); this.busy.set(false); },
    });
  }
}
