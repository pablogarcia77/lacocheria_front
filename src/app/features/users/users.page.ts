import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Role, UserAccount, UserInput } from '../../core/models';

const ROLES: readonly Role[] = ['ADMINISTRADOR', 'CONTADOR', 'VENDEDOR', 'COBRADOR'];

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex items-center gap-3">
          <span class="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-emerald-200 font-display text-xl italic text-moss" aria-hidden="true">LC</span>
          <div>
            <p class="eyebrow">Administración · Accesos</p>
            <h1 class="page-title">Usuarios y roles</h1>
            <p class="mt-2 text-sm text-slate-600">Administrá las cuentas que pueden acceder al sistema.</p>
          </div>
        </div>
        @if (auth.can(['ADMINISTRADOR'])) {
          <button type="button" class="btn-primary" (click)="newUser()" [disabled]="saving()">Nuevo usuario</button>
        }
      </header>

      @if (!auth.can(['ADMINISTRADOR'])) {
        <p class="panel p-6 text-sm text-slate-600">No tenés permiso para administrar usuarios.</p>
      } @else {
        @if (notice()) { <p class="alert-success" role="status">{{ notice() }}</p> }
        @if (listError()) {
          <div class="alert-error" role="alert">
            {{ listError() }}
            @if (!loading()) { <button type="button" class="ml-2 underline" (click)="loadUsers()">Volver a intentar</button> }
          </div>
        }

        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <article class="panel p-4 sm:p-5"><p class="text-xs font-semibold text-slate-500">Cuentas activas</p><p class="mt-2 text-2xl font-semibold text-ink">{{ loading() || listError() ? '—' : counts().active }}</p></article>
          <article class="panel p-4 sm:p-5"><p class="text-xs font-semibold text-slate-500">Administradores</p><p class="mt-2 text-2xl font-semibold text-ink">{{ loading() || listError() ? '—' : counts().admins }}</p></article>
          <article class="panel p-4 sm:p-5"><p class="text-xs font-semibold text-slate-500">Operadores / Caja</p><p class="mt-2 text-2xl font-semibold text-ink">{{ loading() || listError() ? '—' : counts().operators }}</p></article>
          <article class="panel p-4 sm:p-5"><p class="text-xs font-semibold text-slate-500">Suspendidas</p><p class="mt-2 text-2xl font-semibold text-ink">{{ loading() || listError() ? '—' : counts().suspended }}</p></article>
        </div>

        <div class="flex gap-2 border-b border-slate-200" role="tablist" aria-label="Administración de usuarios">
          <button type="button" role="tab" id="accounts-tab" aria-controls="accounts-panel" [attr.aria-selected]="tab() === 'accounts'"
            class="px-4 py-3 text-sm font-semibold" [class.border-b-2]="tab() === 'accounts'" [class.border-moss]="tab() === 'accounts'"
            (click)="tab.set('accounts')">Cuentas</button>
          <button type="button" role="tab" id="permissions-tab" aria-controls="permissions-panel" [attr.aria-selected]="tab() === 'permissions'"
            class="px-4 py-3 text-sm font-semibold" [class.border-b-2]="tab() === 'permissions'" [class.border-moss]="tab() === 'permissions'"
            (click)="tab.set('permissions')">Roles y permisos</button>
        </div>

        @if (tab() === 'accounts') {
          <section id="accounts-panel" role="tabpanel" aria-labelledby="accounts-tab" class="panel p-4 sm:p-6">
            <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div><p class="eyebrow">Equipo</p><h2 class="mt-1 text-xl font-semibold">Cuentas registradas</h2></div>
              @if (!loading() && !listError()) { <span class="text-sm text-slate-500">{{ visibleUsers().length }} de {{ users().length }} cuentas</span> }
            </div>
            <div class="mb-5 grid gap-3 sm:grid-cols-3">
              <label class="field"><span>Buscar por usuario</span><input type="search" aria-label="Buscar por usuario" [ngModel]="search()" (ngModelChange)="search.set($event)" placeholder="Nombre de usuario" /></label>
              <label class="field"><span>Rol</span><select [ngModel]="roleFilter()" (ngModelChange)="roleFilter.set($event)">
                <option value="all">Todos los roles</option>
                @for (role of roles; track role) { <option [value]="role">{{ roleLabels[role] }}</option> }
              </select></label>
              <label class="field"><span>Estado</span><select [ngModel]="stateFilter()" (ngModelChange)="stateFilter.set($event)">
                <option value="all">Todos los estados</option><option value="active">Activas</option><option value="suspended">Suspendidas</option>
              </select></label>
            </div>

            @if (loading()) {
              <p class="py-12 text-center text-sm text-slate-500" role="status">Cargando usuarios…</p>
            } @else if (!listError() && users().length === 0) {
              <p class="empty-state">Todavía no hay usuarios registrados. Creá el primero para empezar.</p>
            } @else if (!listError() && visibleUsers().length === 0) {
              <p class="empty-state">No hay cuentas que coincidan con los filtros.</p>
            } @else if (!listError()) {
              <div class="table-wrap hidden md:block">
                <table class="min-w-[760px]">
                  <thead><tr><th scope="col">Usuario</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col" class="text-right">Acciones</th></tr></thead>
                  <tbody>
                    @for (user of visibleUsers(); track user.id) {
                      <tr>
                        <td><div class="flex items-center gap-3"><span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-moss" aria-hidden="true">{{ initials(user.username) }}</span><span class="break-all font-semibold">{{ user.username }}</span></div></td>
                        <td><span class="badge">{{ roleLabels[user.role] }}</span></td>
                        <td><span class="badge" [class.!bg-amber-100]="!user.active" [class.!text-amber-900]="!user.active">{{ user.active ? 'Activa' : 'Suspendida' }}</span></td>
                        <td><div class="flex flex-wrap justify-end gap-1">
                          <button type="button" class="btn-quiet" (click)="editUser(user)" [disabled]="saving()" [attr.aria-label]="'Editar ' + user.username">Editar</button>
                          <button type="button" class="btn-quiet" (click)="resetPassword(user)" [disabled]="saving()" [attr.aria-label]="'Restablecer clave de ' + user.username">Restablecer clave</button>
                          <span [title]="statusBlockReason(user)"><button type="button" class="btn-quiet" (click)="confirmStatus(user)" [disabled]="saving() || !!statusBlockReason(user)" [attr.aria-label]="(user.active ? 'Suspender ' : 'Reactivar ') + user.username" [attr.title]="statusBlockReason(user)">{{ user.active ? 'Suspender' : 'Reactivar' }}</button></span>
                        </div></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="divide-y divide-slate-200 md:hidden">
                @for (user of visibleUsers(); track user.id) {
                  <article class="space-y-3 py-4 first:pt-0 last:pb-0">
                    <div class="flex items-center gap-3"><span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-moss" aria-hidden="true">{{ initials(user.username) }}</span><h3 class="min-w-0 break-all font-semibold">{{ user.username }}</h3></div>
                    <div class="flex flex-wrap gap-2"><span class="badge">{{ roleLabels[user.role] }}</span><span class="badge" [class.!bg-amber-100]="!user.active" [class.!text-amber-900]="!user.active">{{ user.active ? 'Activa' : 'Suspendida' }}</span></div>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="btn-outline" (click)="editUser(user)" [disabled]="saving()" [attr.aria-label]="'Editar ' + user.username">Editar</button>
                      <button type="button" class="btn-outline" (click)="resetPassword(user)" [disabled]="saving()" [attr.aria-label]="'Restablecer clave de ' + user.username">Restablecer clave</button>
                      <span [title]="statusBlockReason(user)"><button type="button" class="btn-quiet" (click)="confirmStatus(user)" [disabled]="saving() || !!statusBlockReason(user)" [attr.aria-label]="(user.active ? 'Suspender ' : 'Reactivar ') + user.username" [attr.title]="statusBlockReason(user)">{{ user.active ? 'Suspender' : 'Reactivar' }}</button></span>
                    </div>
                  </article>
                }
              </div>
            }
            <p class="mt-5 text-xs text-slate-500">La API no registra nombre personal ni último acceso de estas cuentas.</p>
          </section>
        } @else {
          <section id="permissions-panel" role="tabpanel" aria-labelledby="permissions-tab" class="panel p-4 sm:p-6">
            <h2 class="text-xl font-semibold">Roles y permisos</h2>
            <p class="mt-2 text-sm text-slate-600">Todas las cuentas activas pueden consultar planes, familias y cuotas. Solo administradores pueden consultar cuentas.</p>
            <div class="table-wrap mt-5">
              <table class="min-w-[920px]">
                <thead><tr><th scope="col">Rol</th><th scope="col">Consultar planes, familias y cuotas</th><th scope="col">Gestionar planes</th><th scope="col">Gestionar familias</th><th scope="col">Gestionar cuotas y cobros</th><th scope="col">Gestionar cuentas</th></tr></thead>
                <tbody>
                  @for (role of roles; track role) {
                    <tr><th scope="row" class="px-4 py-4 text-left text-sm font-semibold">{{ roleLabels[role] }}</th>
                      <td>Sí</td><td>{{ role === 'ADMINISTRADOR' ? 'Sí' : 'No' }}</td>
                      <td>{{ role === 'ADMINISTRADOR' || role === 'VENDEDOR' ? 'Sí' : 'No' }}</td>
                      <td>{{ role === 'ADMINISTRADOR' || role === 'CONTADOR' || role === 'COBRADOR' ? 'Sí' : 'No' }}</td>
                      <td>{{ role === 'ADMINISTRADOR' ? 'Sí' : 'No' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }

        <dialog #editorDialog class="m-auto max-h-[90vh] w-[min(94vw,37rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-ink shadow-2xl backdrop:bg-black/60 sm:p-7"
          aria-labelledby="user-editor-title" (cancel)="onEditorCancel($event)" (close)="onEditorClose()">
          @if (createdCredential(); as credential) {
            <h2 id="user-editor-title" class="font-display text-2xl">Cuenta creada</h2>
            <p class="mt-3 text-sm text-slate-600">Compartí esta clave temporal con {{ credential.username }} por un canal seguro. Solo estará disponible hasta que cierres esta ventana; no se envió ninguna invitación.</p>
            <p class="mt-4 break-all rounded-lg bg-slate-100 p-3 font-mono text-sm">{{ credential.password }}</p>
            @if (copyError()) { <p class="alert-error mt-3" role="alert">{{ copyError() }}</p> }
            <div class="mt-5 flex flex-wrap gap-2"><button type="button" class="btn-primary" (click)="copyCredential()">Copiar clave</button><button type="button" class="btn-outline" (click)="closeEditor()">Cerrar</button></div>
          } @else {
            <div class="flex items-start justify-between gap-3">
              <div><p class="eyebrow">Accesos</p><h2 id="user-editor-title" class="mt-1 font-display text-2xl">{{ editorMode() === 'create' ? 'Nuevo usuario' : editorMode() === 'reset' ? 'Restablecer clave' : 'Editar usuario' }}</h2></div>
              <button type="button" class="btn-quiet" (click)="closeEditor()" [disabled]="saving()" aria-label="Cerrar formulario">✕</button>
            </div>
            @if (formError()) { <p class="alert-error mt-4" role="alert">{{ formError() }}</p> }
            <form class="mt-5 space-y-4" #userForm="ngForm" (ngSubmit)="save(passwordField)">
              <label class="field"><span>Nombre de usuario</span><input type="text" name="username" [(ngModel)]="draft.username" required maxlength="100" autocomplete="username" [disabled]="saving() || editorMode() === 'reset' || (editorMode() === 'edit' && editingOwnAccount())" /></label>
              @if (editorMode() === 'edit' && editingOwnAccount()) { <p class="text-xs text-slate-500">No podés cambiar tu propio nombre de usuario durante esta sesión.</p> }
              <label class="field"><span>Rol</span><select name="role" [(ngModel)]="draft.role" required [disabled]="saving() || editorMode() === 'reset'" [title]="demotionBlockReason()">
                @for (role of roles; track role) { <option [value]="role" [disabled]="demotionBlockReason() !== '' && role !== 'ADMINISTRADOR'">{{ roleLabels[role] }}</option> }
              </select></label>
              @if (demotionBlockReason() && editorMode() === 'edit') { <p class="text-xs text-amber-800">{{ demotionBlockReason() }}</p> }
              <label class="field"><span>{{ editorMode() === 'edit' ? 'Nueva contraseña (opcional)' : editorMode() === 'reset' ? 'Nueva contraseña' : 'Contraseña temporal' }}</span>
                <input #passwordField type="password" name="password" autocomplete="new-password" [required]="editorMode() !== 'edit'" [disabled]="saving()" />
                @if (editorMode() === 'edit') { <small class="text-slate-500">Dejala vacía para conservar la contraseña actual.</small> }
              </label>
              <div class="rounded-xl bg-ivory p-4 text-sm"><p class="font-semibold">Permisos del rol</p><p class="mt-1 text-slate-600">{{ permissionSummary(draft.role) }}</p></div>
              <div class="flex flex-wrap gap-2"><button class="btn-primary" type="submit" [disabled]="saving() || userForm.invalid">{{ saving() ? 'Guardando…' : editorMode() === 'create' ? 'Crear usuario' : editorMode() === 'reset' ? 'Restablecer clave' : 'Guardar cambios' }}</button><button class="btn-outline" type="button" (click)="closeEditor()" [disabled]="saving()">Cancelar</button></div>
            </form>
          }
        </dialog>

        <dialog #statusDialog class="m-auto w-[min(94vw,30rem)] rounded-2xl border border-slate-200 bg-white p-5 text-ink shadow-2xl backdrop:bg-black/60 sm:p-7"
          aria-labelledby="status-title" (cancel)="onStatusCancel($event)" (close)="onStatusClose()">
          @if (pendingStatus(); as user) {
            <h2 id="status-title" class="font-display text-2xl">{{ user.active ? 'Suspender cuenta' : 'Reactivar cuenta' }}</h2>
            <p class="mt-3 text-sm text-slate-600">{{ user.active ? '¿Suspender a ' + user.username + '? No podrá iniciar sesión ni utilizar su acceso actual.' : '¿Reactivar a ' + user.username + '? Podrá volver a iniciar sesión.' }}</p>
            @if (statusError()) { <p class="alert-error mt-4" role="alert">{{ statusError() }}</p> }
            <div class="mt-5 flex flex-wrap gap-2"><button type="button" class="btn-primary" (click)="changeStatus()" [disabled]="saving()">{{ saving() ? 'Guardando…' : user.active ? 'Confirmar suspensión' : 'Confirmar reactivación' }}</button><button type="button" class="btn-outline" (click)="closeStatus()" [disabled]="saving()">Cancelar</button></div>
          }
        </dialog>
      }
    </section>
  `,
})
export class UsersPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('editorDialog') editorDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('statusDialog') statusDialog?: ElementRef<HTMLDialogElement>;

  readonly roles = ROLES;
  readonly roleLabels: Record<Role, string> = {
    ADMINISTRADOR: 'Administrador', CONTADOR: 'Contador', VENDEDOR: 'Vendedor', COBRADOR: 'Cobrador',
  };
  readonly users = signal<UserAccount[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly tab = signal<'accounts' | 'permissions'>('accounts');
  readonly search = signal('');
  readonly roleFilter = signal<Role | 'all'>('all');
  readonly stateFilter = signal<'active' | 'suspended' | 'all'>('all');
  readonly counts = computed(() => {
    let active = 0;
    let admins = 0;
    let operators = 0;
    let suspended = 0;
    for (const user of this.users()) {
      if (!user.active) suspended++;
      else {
        active++;
        if (user.role === 'ADMINISTRADOR') admins++;
        else operators++;
      }
    }
    return { active, admins, operators, suspended };
  });
  readonly visibleUsers = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('es-AR');
    return this.users().filter(user =>
      user.username.toLocaleLowerCase('es-AR').includes(query) &&
      (this.roleFilter() === 'all' || user.role === this.roleFilter()) &&
      (this.stateFilter() === 'all' || user.active === (this.stateFilter() === 'active')));
  });
  readonly editorMode = signal<'create' | 'edit' | 'reset'>('create');
  readonly editingId = signal<number | null>(null);
  readonly pendingStatus = signal<UserAccount | null>(null);
  readonly createdCredential = signal<{ username: string; password: string } | null>(null);
  readonly listError = signal('');
  readonly formError = signal('');
  readonly statusError = signal('');
  readonly copyError = signal('');
  readonly notice = signal('');
  draft: { username: string; role: Role } = { username: '', role: 'VENDEDOR' };

  ngOnInit(): void {
    if (this.auth.can(['ADMINISTRADOR'])) this.loadUsers();
  }

  loadUsers(): void {
    if (!this.auth.can(['ADMINISTRADOR'])) return;
    this.loading.set(true);
    this.listError.set('');
    this.api.get<UserAccount[]>('/users').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: users => { this.users.set(users); this.loading.set(false); },
      error: error => { this.listError.set(apiError(error)); this.loading.set(false); },
    });
  }

  initials(username: string): string {
    let result = '';
    let start = true;
    for (const char of username) {
      if (char === ' ' || char === '.' || char === '_' || char === '-' || char === '\t') {
        start = true;
      } else if (start) {
        result += char.toLocaleUpperCase('es-AR');
        if (result.length >= 2) break;
        start = false;
      }
    }
    return result || '?';
  }

  permissionSummary(role: Role): string {
    switch (role) {
      case 'ADMINISTRADOR': return 'Consulta y gestiona planes, familias, cuotas, cobros y cuentas.';
      case 'VENDEDOR': return 'Consulta planes, familias y cuotas; gestiona familias.';
      case 'CONTADOR': return 'Consulta planes, familias y cuotas; gestiona cuotas y cobros.';
      case 'COBRADOR': return 'Consulta planes, familias y cuotas; gestiona cuotas y cobros.';
    }
  }

  editingOwnAccount(): boolean {
    return this.users().some(account => account.id === this.editingId() && account.username === this.auth.session()?.username);
  }

  statusBlockReason(user: UserAccount): string {
    if (!user.active) return '';
    if (user.username === this.auth.session()?.username) return 'No podés suspender tu propia cuenta.';
    if (user.role === 'ADMINISTRADOR' && this.counts().admins <= 1) return 'No podés suspender al último administrador activo.';
    return '';
  }

  demotionBlockReason(): string {
    const user = this.users().find(account => account.id === this.editingId());
    if (!user || !user.active || user.role !== 'ADMINISTRADOR') return '';
    if (user.username === this.auth.session()?.username) return 'No podés quitarte el rol de administrador.';
    if (this.counts().admins <= 1) return 'No podés quitar el rol al último administrador activo.';
    return '';
  }

  newUser(): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving()) return;
    this.editorMode.set('create');
    this.editingId.set(null);
    this.draft = { username: '', role: 'VENDEDOR' };
    this.openEditor();
  }

  editUser(user: UserAccount): void { this.openExisting(user, 'edit'); }
  resetPassword(user: UserAccount): void { this.openExisting(user, 'reset'); }

  private openExisting(user: UserAccount, mode: 'edit' | 'reset'): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving()) return;
    this.editorMode.set(mode);
    this.editingId.set(user.id);
    this.draft = { username: user.username, role: user.role };
    this.openEditor();
  }

  private openEditor(): void {
    this.formError.set('');
    this.copyError.set('');
    this.notice.set('');
    this.editorDialog?.nativeElement.showModal();
  }

  onEditorCancel(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  onEditorClose(): void {
    const passwordField = this.editorDialog?.nativeElement.querySelector<HTMLInputElement>('input[type="password"]');
    if (passwordField) passwordField.value = '';
    this.createdCredential.set(null);
    this.editingId.set(null);
    this.draft = { username: '', role: 'VENDEDOR' };
    this.formError.set('');
    this.copyError.set('');
  }

  closeEditor(): void {
    if (!this.saving()) this.editorDialog?.nativeElement.close();
  }

  save(passwordField: HTMLInputElement): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving() || !this.editorDialog?.nativeElement.open || this.createdCredential()) return;
    const username = this.draft.username.trim();
    const password = passwordField.value;
    const mode = this.editorMode();
    const id = this.editingId();
    if (!username || username.length > 100 || ((mode === 'create' || mode === 'reset') && !password.trim())) {
      this.formError.set('Ingresá un nombre de usuario (máximo 100 caracteres) y una contraseña válida.');
      return;
    }
    if (password && !password.trim()) {
      this.formError.set('La nueva contraseña no puede contener solo espacios.');
      return;
    }
    const existing = this.users().find(user => user.id === id);
    if (mode !== 'create' && !existing) {
      this.formError.set('La cuenta ya no está disponible. Actualizá la lista.');
      return;
    }
    if (mode === 'edit' && existing && existing.username === this.auth.session()?.username && username !== existing.username) {
      this.formError.set('No podés cambiar tu propio nombre de usuario durante esta sesión.');
      return;
    }
    if (mode === 'edit' && this.draft.role !== 'ADMINISTRADOR' && this.demotionBlockReason()) {
      this.formError.set(this.demotionBlockReason());
      return;
    }
    const input: UserInput = mode === 'reset'
      ? { username: existing!.username, role: existing!.role, password }
      : { username, role: this.draft.role };
    if (mode === 'create' || password) input.password = password;
    this.saving.set(true);
    this.formError.set('');
    this.notice.set('');
    const request = id === null
      ? this.api.post<UserAccount>('/users', input)
      : this.api.put<UserAccount>(`/users/${id}`, input);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: user => {
        passwordField.value = '';
        this.saving.set(false);
        if (mode === 'create') {
          this.createdCredential.set({ username: user.username, password });
        } else {
          this.closeEditor();
          this.notice.set(mode === 'reset' ? 'Clave restablecida correctamente.' : 'Usuario actualizado correctamente.');
        }
        this.loadUsers();
      },
      error: error => { this.saving.set(false); this.formError.set(apiError(error)); },
    });
  }

  async copyCredential(): Promise<void> {
    const credential = this.createdCredential();
    if (!credential) return;
    try {
      await navigator.clipboard.writeText(credential.password);
      this.copyError.set('');
    } catch {
      this.copyError.set('No se pudo copiar la clave. Copiala manualmente antes de cerrar.');
    }
  }

  confirmStatus(user: UserAccount): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving() || this.statusBlockReason(user)) return;
    this.pendingStatus.set(user);
    this.statusError.set('');
    this.notice.set('');
    this.statusDialog?.nativeElement.showModal();
  }

  onStatusCancel(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  onStatusClose(): void {
    this.pendingStatus.set(null);
    this.statusError.set('');
  }

  closeStatus(): void {
    if (!this.saving()) this.statusDialog?.nativeElement.close();
  }

  changeStatus(): void {
    const user = this.pendingStatus();
    if (!this.auth.can(['ADMINISTRADOR']) || !user || this.saving() || this.statusBlockReason(user)) return;
    this.saving.set(true);
    this.statusError.set('');
    this.api.put<UserAccount>(`/users/${user.id}/status`, { active: !user.active })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.saving.set(false);
          this.users.update(users => users.map(account => account.id === updated.id ? updated : account));
          this.closeStatus();
          this.notice.set(updated.active ? 'Cuenta reactivada correctamente.' : 'Cuenta suspendida correctamente.');
        },
        error: error => { this.saving.set(false); this.statusError.set(apiError(error)); },
      });
  }
}
