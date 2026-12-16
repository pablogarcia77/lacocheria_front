import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Role, UserAccount, UserInput } from '../../core/models';

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Administración · Accesos</p>
          <h1 class="page-title">Usuarios</h1>
          <p class="mt-2 text-sm text-slate-600">Gestioná las personas que pueden acceder al sistema y sus permisos.</p>
        </div>
        @if (auth.can(['ADMINISTRADOR'])) {
          <button type="button" class="btn-primary" (click)="newUser()" [disabled]="saving()">Nuevo usuario</button>
        }
      </header>

      @if (!auth.can(['ADMINISTRADOR'])) {
        <p class="panel text-sm text-slate-600">No tenés permiso para administrar usuarios.</p>
      } @else {
        @if (notice()) {
          <p class="alert-success" role="status">{{ notice() }}</p>
        }

        @if (editorOpen()) {
          <section class="panel space-y-5" aria-labelledby="user-form-title">
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="eyebrow">{{ editingId() === null ? 'Alta de acceso' : 'Editar acceso' }}</p>
                <h2 id="user-form-title" class="mt-1 text-xl font-semibold text-slate-900">
                  {{ editingId() === null ? 'Nuevo usuario' : 'Modificar usuario' }}
                </h2>
              </div>
              <button type="button" class="btn-quiet" (click)="cancel()" [disabled]="saving()">Cancelar</button>
            </div>

            @if (formError()) {
              <p class="alert-error" role="alert">{{ formError() }}</p>
            }
            <form class="grid gap-5 md:grid-cols-2" #userForm="ngForm" (ngSubmit)="save(passwordField)">
              <label class="field">
                <span>Nombre de usuario</span>
                <input type="text" name="username" [(ngModel)]="draft.username" required maxlength="100"
                  autocomplete="username" [disabled]="saving()" />
              </label>
              <label class="field">
                <span>Rol</span>
                <select name="role" [(ngModel)]="draft.role" required [disabled]="saving()">
                  @for (role of roles; track role) {
                    <option [value]="role">{{ roleLabels[role] }}</option>
                  }
                </select>
              </label>
              <label class="field md:col-span-2">
                <span>{{ editingId() === null ? 'Contraseña' : 'Nueva contraseña (opcional)' }}</span>
                <input #passwordField type="password" name="password" autocomplete="new-password"
                  [required]="editingId() === null" [disabled]="saving()" />
                @if (editingId() !== null) {
                  <small class="text-slate-500">Dejala vacía para mantener la contraseña actual.</small>
                }
              </label>
              <div class="flex flex-wrap items-center gap-3 md:col-span-2">
                <button class="btn-primary" type="submit" [disabled]="saving() || userForm.invalid">
                  {{ saving() ? 'Guardando…' : editingId() === null ? 'Crear usuario' : 'Guardar cambios' }}
                </button>
                <button class="btn-outline" type="button" (click)="cancel()" [disabled]="saving()">Cancelar</button>
              </div>
            </form>
          </section>
        }

        <section class="panel" aria-labelledby="users-list-title">
          <div class="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p class="eyebrow">Equipo</p>
              <h2 id="users-list-title" class="mt-1 text-xl font-semibold text-slate-900">Cuentas registradas</h2>
            </div>
            @if (!loading() && !listError()) {
              <span class="text-sm text-slate-500">{{ users().length }} {{ users().length === 1 ? 'usuario' : 'usuarios' }}</span>
            }
          </div>

          @if (listError()) {
            <div class="alert-error" role="alert">
              <p>{{ listError() }}</p>
              @if (!loading()) {
                <button type="button" class="mt-2 underline" (click)="loadUsers()">Volver a intentar</button>
              }
            </div>
          }
          @if (loading()) {
            <p class="py-12 text-center text-sm text-slate-500" role="status">Cargando usuarios…</p>
          } @else if (!listError() && users().length === 0) {
            <p class="empty-state">Todavía no hay usuarios registrados. Creá el primero para empezar.</p>
          } @else if (users().length > 0) {
            <div class="table-wrap hidden md:block">
              <table class="w-full border-collapse text-left text-sm">
                <thead class="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <tr><th class="px-4 py-3 font-medium">Usuario</th><th class="px-4 py-3 font-medium">Rol</th><th class="px-4 py-3 text-right font-medium">Acciones</th></tr>
                </thead>
                <tbody>
                  @for (user of users(); track user.id) {
                    <tr class="border-b border-slate-100 last:border-0">
                      <td class="px-4 py-4 font-medium text-slate-900">{{ user.username }}</td>
                      <td class="px-4 py-4"><span class="badge">{{ roleLabels[user.role] }}</span></td>
                      <td class="px-4 py-4 text-right">
                        <div class="flex justify-end gap-2">
                          <button type="button" class="btn-quiet" (click)="editUser(user)" [disabled]="saving()" [attr.aria-label]="'Editar ' + user.username">Editar</button>
                          <button type="button" class="btn-quiet text-red-700" (click)="deleteUser(user)" [disabled]="saving()" [attr.aria-label]="'Eliminar ' + user.username">Eliminar</button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="divide-y divide-slate-200 md:hidden">
              @for (user of users(); track user.id) {
                <article class="space-y-3 py-4 first:pt-0 last:pb-0">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="font-medium text-slate-900 break-all">{{ user.username }}</h3>
                    <span class="badge">{{ roleLabels[user.role] }}</span>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button type="button" class="btn-outline" (click)="editUser(user)" [disabled]="saving()" [attr.aria-label]="'Editar ' + user.username">Editar</button>
                    <button type="button" class="btn-quiet text-red-700" (click)="deleteUser(user)" [disabled]="saving()" [attr.aria-label]="'Eliminar ' + user.username">Eliminar</button>
                  </div>
                </article>
              }
            </div>
          }
        </section>
      }
    </section>
  `,
})
export class UsersPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly roles: readonly Role[] = ['ADMINISTRADOR', 'CONTADOR', 'VENDEDOR', 'COBRADOR'];
  readonly roleLabels: Record<Role, string> = {
    ADMINISTRADOR: 'Administrador',
    CONTADOR: 'Contador',
    VENDEDOR: 'Vendedor',
    COBRADOR: 'Cobrador',
  };
  readonly users = signal<UserAccount[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly editorOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly listError = signal('');
  readonly formError = signal('');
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
      next: users => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: error => {
        this.listError.set(apiError(error));
        this.loading.set(false);
      },
    });
  }

  newUser(): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving()) return;
    this.editingId.set(null);
    this.draft = { username: '', role: 'VENDEDOR' };
    this.formError.set('');
    this.notice.set('');
    this.editorOpen.set(true);
  }

  editUser(user: UserAccount): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving()) return;
    this.editingId.set(user.id);
    this.draft = { username: user.username, role: user.role };
    this.formError.set('');
    this.notice.set('');
    this.editorOpen.set(true);
  }

  cancel(): void {
    if (this.saving()) return;
    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draft = { username: '', role: 'VENDEDOR' };
    this.formError.set('');
  }

  save(passwordField: HTMLInputElement): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving() || !this.editorOpen()) return;
    const username = this.draft.username.trim();
    const password = passwordField.value;
    const id = this.editingId();
    if (!username || (id === null && !password.trim())) {
      this.formError.set('Ingresá un nombre de usuario y una contraseña válida.');
      return;
    }
    if (password && !password.trim()) {
      this.formError.set('La nueva contraseña no puede contener solo espacios.');
      return;
    }

    const input: UserInput = { username, role: this.draft.role };
    if (id === null || password) input.password = password;
    passwordField.value = '';
    this.saving.set(true);
    this.formError.set('');
    this.notice.set('');
    const request = id === null
      ? this.api.post<UserAccount>('/users', input)
      : this.api.put<UserAccount>(`/users/${id}`, input);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.cancel();
        this.notice.set(id === null ? 'Usuario creado correctamente.' : 'Usuario actualizado correctamente.');
        this.loadUsers();
      },
      error: error => {
        this.saving.set(false);
        this.formError.set(apiError(error));
      },
    });
  }

  deleteUser(user: UserAccount): void {
    if (!this.auth.can(['ADMINISTRADOR']) || this.saving()) return;
    if (!window.confirm(`¿Eliminar al usuario «${user.username}»? Esta acción no se puede deshacer.`)) return;
    this.saving.set(true);
    this.listError.set('');
    this.notice.set('');
    this.api.delete(`/users/${user.id}`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        if (this.editingId() === user.id) this.cancel();
        this.notice.set('Usuario eliminado correctamente.');
        this.loadUsers();
      },
      error: error => {
        this.saving.set(false);
        this.listError.set(apiError(error));
      },
    });
  }

}
