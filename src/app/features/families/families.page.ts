import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Family, FamilyInput, Member, Plan, Relationship } from '../../core/models';

type View = 'list' | 'details' | 'create' | 'edit';

@Component({
  selector: 'app-families-page',
  standalone: true,
  imports: [DatePipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-7">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Padrón de familias</p>
          <h1 class="page-title">Grupos familiares</h1>
          <p class="mt-2 text-sm text-slate-600">Integrantes, vínculos y planes en un solo lugar.</p>
        </div>
        @if (canWrite && view !== 'create') {
          <button type="button" class="btn-primary" (click)="create()">Nueva familia</button>
        }
      </header>

      @if (error) {
        <div class="alert-error" role="alert">{{ error }}</div>
      }
      @if (success) {
        <div class="alert-success" role="status">{{ success }}</div>
      }
      @if (plansError) {
        <div class="alert-error" role="alert">
          {{ plansError }}
          <button type="button" class="btn-outline ml-3" (click)="loadPlans()">Reintentar planes</button>
        </div>
      }

      <div class="panel">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-lg font-semibold text-slate-900">Familias registradas</h2>
          <button type="button" class="btn-quiet" (click)="loadFamilies()" [disabled]="loading">Actualizar listado</button>
        </div>
        @if (loading) {
          <p class="py-10 text-center text-sm text-slate-600" role="status">Cargando familias…</p>
        } @else if (!error && families.length === 0) {
          <p class="empty-state">Todavía no hay familias registradas.</p>
        } @else if (families.length > 0) {
          <div class="table-wrap mt-5">
            <table class="w-full text-left text-sm">
              <thead>
                <tr class="border-b border-slate-200 text-slate-600">
                  <th scope="col" class="px-3 py-3 font-medium">Familia</th>
                  <th scope="col" class="px-3 py-3 font-medium">Plan</th>
                  <th scope="col" class="px-3 py-3 font-medium">Integrantes</th>
                  <th scope="col" class="px-3 py-3 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (family of families; track family.id) {
                  <tr class="border-b border-slate-100 align-top last:border-0">
                    <td class="px-3 py-4">
                      <strong class="block font-medium text-slate-900">{{ titularName(family) }}</strong>
                      <span class="text-xs text-slate-500">Familia #{{ family.id }}</span>
                    </td>
                    <td class="px-3 py-4">{{ planName(family.planId) }}</td>
                    <td class="px-3 py-4">{{ family.members.length }}</td>
                    <td class="px-3 py-3">
                      <div class="flex flex-wrap gap-2">
                        <button type="button" class="btn-quiet" (click)="open(family.id, 'details')">Ver detalle</button>
                        @if (canWrite) {
                          <button type="button" class="btn-quiet" (click)="open(family.id, 'edit')">Editar</button>
                          <button type="button" class="btn-quiet text-red-700" (click)="remove(family)" [disabled]="deletingId === family.id">
                            {{ deletingId === family.id ? 'Eliminando…' : 'Eliminar' }}
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      @if (loadingDetails) {
        <div class="panel" role="status">Cargando detalle de la familia…</div>
      }
      @if (detailError) {
        <div class="alert-error" role="alert">{{ detailError }}</div>
      }

      @if (view === 'details' && selectedFamily; as family) {
        <section class="panel space-y-6" aria-label="Detalle de familia">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="eyebrow">Familia #{{ family.id }}</p>
              <h2 class="text-xl font-semibold text-slate-900">{{ titularName(family) }}</h2>
              <p class="mt-1 text-sm text-slate-600">Plan: {{ planName(family.planId) }}</p>
            </div>
            <div class="flex gap-2">
              @if (canWrite) {
                <button type="button" class="btn-outline" (click)="open(family.id, 'edit')">Editar familia</button>
              }
              <button type="button" class="btn-quiet" (click)="close()">Cerrar</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="w-full text-left text-sm">
              <thead>
                <tr class="border-b border-slate-200 text-slate-600">
                  <th scope="col" class="px-3 py-3 font-medium">Integrante</th>
                  <th scope="col" class="px-3 py-3 font-medium">DNI</th>
                  <th scope="col" class="px-3 py-3 font-medium">Nacimiento</th>
                  <th scope="col" class="px-3 py-3 font-medium">Vínculo</th>
                  <th scope="col" class="px-3 py-3 font-medium">Teléfono</th>
                  <th scope="col" class="px-3 py-3 font-medium">Domicilio</th>
                </tr>
              </thead>
              <tbody>
                @for (member of family.members; track member.dni) {
                  <tr class="border-b border-slate-100 align-top last:border-0">
                    <td class="px-3 py-4 font-medium text-slate-900">{{ member.name }}</td>
                    <td class="px-3 py-4">{{ member.dni }}</td>
                    <td class="px-3 py-4">{{ member.birthDate | date:'dd/MM/yyyy' }}</td>
                    <td class="px-3 py-4">
                      {{ relationshipLabel(member.relationship) }}
                      @if (member.relationshipDescription) {
                        <span class="block text-xs text-slate-600">{{ member.relationshipDescription }}</span>
                      }
                    </td>
                    <td class="px-3 py-4">{{ member.phone }}</td>
                    <td class="px-3 py-4">{{ member.address }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      @if (canWrite && (view === 'create' || view === 'edit')) {
        <section class="panel space-y-6" aria-label="Formulario de familia">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="eyebrow">{{ view === 'create' ? 'Alta de grupo' : 'Actualización de grupo' }}</p>
              <h2 class="text-xl font-semibold text-slate-900">{{ view === 'create' ? 'Nueva familia' : 'Editar familia #' + selectedFamily?.id }}</h2>
            </div>
            <button type="button" class="btn-quiet" (click)="close()" [disabled]="saving">Cancelar</button>
          </div>
          @if (formError) {
            <div class="alert-error" role="alert">{{ formError }}</div>
          }
          <form (ngSubmit)="save()" novalidate class="space-y-6">
            <div class="field max-w-lg">
              <label for="family-plan">Plan *</label>
              <select id="family-plan" name="planId" [(ngModel)]="draft.planId" [disabled]="loadingPlans || saving">
                <option [ngValue]="0">Seleccioná un plan</option>
                @for (plan of plans; track plan.id) {
                  @if (plan.active || (view === 'edit' && plan.id === draft.planId)) {
                    <option [ngValue]="plan.id">{{ plan.name }}{{ plan.active ? '' : ' (inactivo)' }}</option>
                  }
                }
              </select>
              @if (loadingPlans) {
                <p class="text-xs text-slate-600">Cargando planes…</p>
              } @else if (!activePlansAvailable) {
                <p class="text-xs text-slate-600">No hay planes activos para nuevas familias.</p>
              }
            </div>
            <div class="space-y-5">
              <div>
                <h3 class="text-lg font-semibold text-slate-900">Integrantes</h3>
                <p class="mt-1 text-sm text-slate-600">Debe haber exactamente un titular. La fecha de nacimiento es obligatoria para todos; no se aplican límites de edad del plan.</p>
              </div>
              @for (member of draft.members; track member; let index = $index) {
                <fieldset class="rounded-xl border border-slate-200 p-4 sm:p-5" [disabled]="saving">
                  <legend class="px-2 text-sm font-semibold text-slate-800">Integrante {{ index + 1 }}</legend>
                  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div class="field">
                      <label [for]="'member-name-' + index">Nombre y apellido *</label>
                      <input [id]="'member-name-' + index" [name]="'name-' + index" [(ngModel)]="member.name" maxlength="255" required autocomplete="off" />
                    </div>
                    <div class="field">
                      <label [for]="'member-dni-' + index">DNI *</label>
                      <input [id]="'member-dni-' + index" [name]="'dni-' + index" [(ngModel)]="member.dni" maxlength="32" required inputmode="numeric" autocomplete="off" />
                    </div>
                    <div class="field">
                      <label [for]="'member-birth-' + index">Fecha de nacimiento *</label>
                      <input type="date" [id]="'member-birth-' + index" [name]="'birth-' + index" [(ngModel)]="member.birthDate" [max]="today" required />
                    </div>
                    <div class="field">
                      <label [for]="'member-phone-' + index">Teléfono *</label>
                      <input type="tel" [id]="'member-phone-' + index" [name]="'phone-' + index" [(ngModel)]="member.phone" maxlength="255" required />
                    </div>
                    <div class="field">
                      <label [for]="'member-address-' + index">Domicilio *</label>
                      <input [id]="'member-address-' + index" [name]="'address-' + index" [(ngModel)]="member.address" maxlength="255" required />
                    </div>
                    <div class="field">
                      <label [for]="'member-relationship-' + index">Vínculo *</label>
                      <select [id]="'member-relationship-' + index" [name]="'relationship-' + index" [(ngModel)]="member.relationship" required>
                        <option value="TITULAR">Titular</option>
                        <option value="CONYUGE">Cónyuge</option>
                        <option value="HIJO">Hijo/a</option>
                        <option value="ADHERENTE">Adherente</option>
                      </select>
                    </div>
                    <div class="field sm:col-span-2 lg:col-span-3">
                      <label [for]="'member-description-' + index">Descripción del vínculo (opcional)</label>
                      <input [id]="'member-description-' + index" [name]="'description-' + index" [(ngModel)]="member.relationshipDescription" maxlength="255" placeholder="Por ejemplo: parentesco o aclaración" />
                    </div>
                  </div>
                  <button type="button" class="btn-quiet mt-3 text-red-700" (click)="removeMember(index)" [disabled]="draft.members.length === 1">Quitar integrante</button>
                </fieldset>
              }
              <div class="flex flex-wrap gap-2">
                <button type="button" class="btn-outline" (click)="addMember('CONYUGE')" [disabled]="saving">+ Cónyuge</button>
                <button type="button" class="btn-outline" (click)="addMember('HIJO')" [disabled]="saving">+ Hijo/a</button>
                <button type="button" class="btn-outline" (click)="addMember('ADHERENTE')" [disabled]="saving">+ Adherente</button>
              </div>
            </div>
            <div class="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
              <button type="submit" class="btn-primary" [disabled]="saving || loadingPlans">{{ saving ? 'Guardando…' : 'Guardar familia' }}</button>
              <button type="button" class="btn-outline" (click)="close()" [disabled]="saving">Cancelar</button>
            </div>
          </form>
        </section>
      }
    </section>
  `,
})
export class FamiliesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  families: Family[] = [];
  plans: Plan[] = [];
  private planNames = new Map<number, string>();
  selectedFamily: Family | null = null;
  draft: FamilyInput = { planId: 0, members: [this.blankMember('TITULAR')] };
  view: View = 'list';
  loading = true;
  loadingPlans = true;
  loadingDetails = false;
  saving = false;
  deletingId: number | null = null;
  error = '';
  plansError = '';
  detailError = '';
  formError = '';
  success = '';
  private detailRequest = 0;
  readonly today = this.localToday();

  get canWrite(): boolean { return this.auth.can(['ADMINISTRADOR', 'VENDEDOR']); }
  get activePlansAvailable(): boolean { return this.plans.some(plan => plan.active); }

  ngOnInit(): void {
    this.loadFamilies();
    this.loadPlans();
  }

  loadFamilies(): void {
    this.loading = true;
    this.error = '';
    this.api.get<Family[]>('/families').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: families => { this.families = families; this.loading = false; this.cdr.markForCheck(); },
      error: error => { this.error = apiError(error); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  loadPlans(): void {
    this.loadingPlans = true;
    this.plansError = '';
    this.api.get<Plan[]>('/plans').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: plans => {
        this.plans = plans;
        this.planNames = new Map(plans.map(plan => [plan.id, plan.name]));
        this.loadingPlans = false;
        this.cdr.markForCheck();
      },
      error: error => { this.plansError = `No se pudieron cargar los planes. ${apiError(error)}`; this.loadingPlans = false; this.cdr.markForCheck(); },
    });
  }

  titularName(family: Family): string {
    return family.members.find(member => member.relationship === 'TITULAR')?.name || `Familia #${family.id}`;
  }

  planName(planId: number): string { return this.planNames.get(planId) || `Plan #${planId}`; }

  relationshipLabel(relationship: Relationship): string {
    switch (relationship) {
      case 'TITULAR': return 'Titular';
      case 'CONYUGE': return 'Cónyuge';
      case 'HIJO': return 'Hijo/a';
      case 'ADHERENTE': return 'Adherente';
    }
  }

  create(): void {
    if (!this.canWrite) return;
    this.detailRequest++;
    this.loadingDetails = false;
    this.detailError = '';
    this.formError = '';
    this.success = '';
    this.selectedFamily = null;
    this.draft = { planId: 0, members: [this.blankMember('TITULAR')] };
    this.view = 'create';
  }

  open(id: number, target: 'details' | 'edit'): void {
    if (target === 'edit' && !this.canWrite) return;
    const request = ++this.detailRequest;
    this.view = 'list';
    this.selectedFamily = null;
    this.detailError = '';
    this.formError = '';
    this.success = '';
    this.loadingDetails = true;
    this.api.get<Family>(`/families/${id}`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: family => {
        if (request !== this.detailRequest) return;
        this.selectedFamily = family;
        if (target === 'edit') {
          this.draft = { planId: family.planId, members: family.members.map(member => ({ ...member })) };
        }
        this.view = target;
        this.loadingDetails = false;
        this.cdr.markForCheck();
      },
      error: error => {
        if (request !== this.detailRequest) return;
        this.detailError = apiError(error);
        this.loadingDetails = false;
        this.cdr.markForCheck();
      },
    });
  }

  close(): void {
    if (this.saving) return;
    this.detailRequest++;
    this.loadingDetails = false;
    this.detailError = '';
    this.formError = '';
    this.selectedFamily = null;
    this.view = 'list';
  }

  addMember(relationship: Relationship): void {
    if (!this.canWrite || this.saving) return;
    this.draft.members.push(this.blankMember(relationship));
    this.formError = '';
  }

  removeMember(index: number): void {
    if (!this.canWrite || this.saving || this.draft.members.length <= 1) return;
    this.draft.members.splice(index, 1);
    this.formError = '';
  }

  save(): void {
    if (!this.canWrite || this.saving || (this.view !== 'create' && this.view !== 'edit')) return;
    this.formError = this.validate();
    if (this.formError) return;
    const body: FamilyInput = {
      planId: this.draft.planId,
      members: this.draft.members.map(member => ({
        ...member,
        dni: member.dni.trim(),
        name: member.name.trim(),
        phone: member.phone.trim(),
        address: member.address.trim(),
        relationshipDescription: member.relationshipDescription?.trim() || null,
      })),
    };
    const editingId = this.view === 'edit' ? this.selectedFamily?.id : null;
    if (this.view === 'edit' && editingId == null) return;
    this.saving = true;
    const operation = editingId == null
      ? this.api.post<Family>('/families', body)
      : this.api.put<Family>(`/families/${editingId}`, body);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: family => {
        const index = this.families.findIndex(item => item.id === family.id);
        if (index >= 0) this.families = this.families.map(item => item.id === family.id ? family : item);
        else this.families = [...this.families, family];
        this.selectedFamily = family;
        this.view = 'details';
        this.formError = '';
        this.success = editingId == null ? 'Familia creada correctamente.' : 'Familia actualizada correctamente.';
        this.saving = false;
        this.cdr.markForCheck();
      },
      error: error => { this.formError = apiError(error); this.saving = false; this.cdr.markForCheck(); },
    });
  }

  remove(family: Family): void {
    if (!this.canWrite || this.deletingId !== null) return;
    if (!window.confirm(`¿Eliminar la familia de ${this.titularName(family)} y todos sus integrantes? Esta acción no se puede deshacer.`)) return;
    this.error = '';
    this.success = '';
    this.deletingId = family.id;
    this.api.delete(`/families/${family.id}`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.families = this.families.filter(item => item.id !== family.id);
        if (this.selectedFamily?.id === family.id) this.close();
        this.success = 'Familia eliminada correctamente.';
        this.deletingId = null;
        this.cdr.markForCheck();
      },
      error: error => { this.error = apiError(error); this.deletingId = null; this.cdr.markForCheck(); },
    });
  }

  private validate(): string {
    if (!this.draft.planId) return 'Seleccioná un plan para la familia.';
    if (this.draft.members.length === 0) return 'Agregá al menos un integrante.';
    if (this.draft.members.filter(member => member.relationship === 'TITULAR').length !== 1) {
      return 'La familia debe tener exactamente un titular.';
    }
    const dnis = new Set<string>();
    for (const [index, member] of this.draft.members.entries()) {
      const row = index + 1;
      if (!member.name.trim() || !member.dni.trim() || !member.phone.trim() || !member.address.trim()) {
        return `Completá nombre, DNI, teléfono y domicilio del integrante ${row}.`;
      }
      if (!member.birthDate) return `Ingresá la fecha de nacimiento del integrante ${row}.`;
      if (member.birthDate > this.today) return `La fecha de nacimiento del integrante ${row} no puede ser futura.`;
      if (dnis.has(member.dni.trim())) return `El DNI ${member.dni.trim()} está repetido en esta familia.`;
      dnis.add(member.dni.trim());
    }
    return '';
  }

  private blankMember(relationship: Relationship): Member {
    return { dni: '', name: '', phone: '', address: '', birthDate: '', relationship, relationshipDescription: null };
  }

  private localToday(): string {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
