import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, catchError, forkJoin, of, switchMap, timer } from 'rxjs';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Family, FamilyInput, FuneralService, Installment, LegacyCertificate, LegacyCertificateSummary, Member, Plan, Relationship } from '../../core/models';

type View = 'list' | 'details' | 'create' | 'edit';
type FamilyDraft = Omit<FamilyInput, 'funeralService'> & { funeralService: FuneralService | null };

@Component({
  selector: 'app-families-page',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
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

      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Resumen del padrón">
        <div class="panel p-3 sm:p-4"><p class="text-xs text-slate-600">Familias registradas</p><strong class="mt-1 block text-xl font-semibold tabular-nums">{{ loading || error ? '—' : families.length }}</strong></div>
        <div class="panel p-3 sm:p-4"><p class="text-xs text-slate-600">Integrantes totales</p><strong class="mt-1 block text-xl font-semibold tabular-nums">{{ loading || error ? '—' : totalMembers }}</strong></div>
        <div class="panel col-span-2 p-3 sm:col-span-1 sm:p-4"><p class="text-xs text-slate-600">Sin elección funeraria</p><strong class="mt-1 block text-xl font-semibold tabular-nums" [class.text-amber-800]="withoutChoice > 0">{{ loading || error ? '—' : withoutChoice }}</strong></div>
      </div>

      <div class="panel p-4 sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-lg font-semibold text-slate-900">Familias registradas</h2>
          <button type="button" class="btn-quiet" (click)="loadFamilies()" [disabled]="loading">Actualizar listado</button>
        </div>
        <div class="mt-4 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div class="field">
            <label for="family-search">Buscar por DNI, nombre o N.º de familia</label>
            <input #familySearch id="family-search" name="familySearch" type="search" [ngModel]="searchQuery"
              (ngModelChange)="setSearch($event)" (focus)="searchFocused=true" (blur)="closeSearch()"
              (keydown.enter)="chooseFirst($event)" (keydown.escape)="searchFocused=false"
              [attr.aria-expanded]="searchFocused && !!searchQuery.trim()" aria-controls="family-search-results"
              placeholder="Apellido, DNI o #42" autocomplete="off" />
            @if (searchFocused && searchQuery.trim() && !loading && !error) {
              <div id="family-search-results" class="max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1" aria-live="polite">
                @if (visibleFamilies.length) {
                  <p class="px-2 py-1 text-xs font-normal text-slate-600">Enter abre el primer grupo coincidente</p>
                  @for (family of visibleFamilies; track family.id) {
                    <button type="button" class="w-full rounded-lg px-3 py-2 text-left hover:bg-emerald-50 focus-visible:bg-emerald-50"
                      (mousedown)="$event.preventDefault()" (click)="selectSearchResult(family.id)">
                      <strong class="block text-sm font-semibold text-ink">{{ titularName(family) }}</strong>
                      <span class="block text-xs font-normal text-slate-600">Grupo #{{ family.id }} · {{ family.members.length }} {{ family.members.length === 1 ? 'integrante' : 'integrantes' }}</span>
                    </button>
                  }
                } @else {
                  <p class="px-3 py-2 text-xs font-normal text-slate-600">No hay grupos coincidentes.</p>
                }
              </div>
            }
          </div>
          <label class="field" for="family-plan-filter">Plan
            <select id="family-plan-filter" [ngModel]="planFilter" (ngModelChange)="setPlanFilter($event)" [disabled]="loadingPlans || !!plansError">
              <option [ngValue]="null">Todos los planes</option>
              @for (plan of plans; track plan.id) { <option [ngValue]="plan.id">{{ plan.name }}{{ plan.active ? '' : ' · Archivado' }}</option> }
            </select>
          </label>
        </div>
        @if (loading) {
          <p class="py-10 text-center text-sm text-slate-600" role="status">Cargando familias…</p>
        } @else if (!error && families.length === 0) {
          <p class="empty-state mt-5">Todavía no hay familias registradas.</p>
        } @else if (!error && visibleFamilies.length === 0) {
          <p class="empty-state mt-5" role="status">No hay grupos familiares que coincidan con los filtros.</p>
        } @else if (!error && visibleFamilies.length > 0) {
          <div class="table-wrap mt-5">
            <table class="w-full min-w-[840px] text-left text-sm">
              <thead>
                <tr class="border-b border-slate-200 text-slate-600">
                  <th scope="col" class="px-3 py-3 font-medium">Familia</th>
                  <th scope="col" class="px-3 py-3 font-medium">Plan</th>
                  <th scope="col" class="px-3 py-3 font-medium">Elección funeraria</th>
                  <th scope="col" class="px-3 py-3 font-medium">Integrantes</th>
                  <th scope="col" class="px-3 py-3 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (family of visibleFamilies; track family.id) {
                  <tr class="border-b border-slate-100 align-top last:border-0" [class.bg-emerald-50]="selectedFamily?.id === family.id && view !== 'list'" [attr.aria-selected]="selectedFamily?.id === family.id && view !== 'list'">
                    <td class="px-3 py-4">
                      <strong class="block font-semibold text-slate-900">{{ titularName(family) }}</strong>
                      <span class="text-xs tabular-nums text-slate-600">Familia #{{ family.id }}</span>
                    </td>
                    <td class="px-3 py-4">
                      {{ planName(family.planId) }}
                      @if (planStatus(family.planId) === false) { <span class="block text-xs text-amber-800">Plan archivado</span> }
                    </td>
                    <td class="px-3 py-4"><span class="badge whitespace-nowrap"
                      [style.background-color]="family.funeralService ? null : '#fef3c7'"
                      [style.color]="family.funeralService ? null : '#92400e'">{{ family.funeralService ? funeralServiceLabel(family.funeralService) : 'Sin registrar' }}</span></td>
                    <td class="px-3 py-4 tabular-nums">{{ family.members.length }}</td>
                    <td class="px-3 py-3">
                      <div class="flex flex-wrap items-center gap-1">
                        <button type="button" class="btn-quiet" (click)="open(family.id, 'details')">Ver detalle</button>
                        @if (canWrite) { <button type="button" class="btn-quiet" (click)="open(family.id, 'edit')">Editar</button> }
                        <a class="btn-quiet" routerLink="/cuotas" [queryParams]="{familyId: family.id}" [attr.aria-label]="'Ver cuotas y pagos de la familia ' + family.id">Ver cuotas</a>
                        @if (canWrite) {
                          <button type="button" class="btn-quiet" (click)="toggleActions(family.id)" [attr.aria-expanded]="actionsFamilyId === family.id"
                            [attr.aria-controls]="'family-actions-' + family.id" [attr.aria-label]="'Más acciones de la familia ' + family.id">⋯</button>
                        }
                      </div>
                      @if (canWrite && actionsFamilyId === family.id) {
                        <div [id]="'family-actions-' + family.id" class="mt-1 rounded-lg border border-red-200 bg-red-50 p-1">
                          <button type="button" class="btn-quiet w-full !justify-start !text-red-800" (click)="prepareDelete(family)">Eliminar definitivamente</button>
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      <section class="panel space-y-5 p-4 sm:p-6" aria-labelledby="legacy-title">
        <div>
          <p class="eyebrow">Archivo de consulta · separado del padrón actual</p>
          <h2 id="legacy-title" class="text-lg font-semibold text-slate-900">Histórico SEPELIO</h2>
          <p class="mt-1 text-sm text-slate-600">Buscá por nombre de titular o integrante. Los certificados históricos no forman parte de las familias ni de las cuotas actuales.</p>
        </div>
        <div class="field">
          <label for="legacy-search">Nombre en el histórico</label>
          <input id="legacy-search" name="legacySearch" type="search" [ngModel]="legacyQuery"
            (ngModelChange)="setLegacySearch($event)" autocomplete="off"
            aria-controls="legacy-results" placeholder="Nombre o apellido" />
        </div>
        <div id="legacy-results" aria-live="polite">
          @if (legacyLoading) {
            <p class="text-sm text-slate-600" role="status">Buscando certificados…</p>
          } @else if (legacyError) {
            <p class="alert-error" role="alert">{{ legacyError }}</p>
          } @else if (legacyQuery.trim().length < 2) {
            <p class="text-sm text-slate-600">Escribí al menos dos caracteres del nombre.</p>
          } @else if (legacyResults.length === 0) {
            <p class="empty-state" role="status">No se encontraron certificados para ese nombre.</p>
          } @else {
            <p class="mb-2 text-xs text-slate-600">Hasta 50 certificados por búsqueda. Si no aparece el que buscás, precisá el nombre.</p>
            <ul class="space-y-2">
              @for (certificate of legacyResults; track certificate.number) {
                <li>
                  <button type="button" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-emerald-50 focus-visible:bg-emerald-50"
                    (click)="selectLegacyCertificate(certificate.number)"
                    [attr.aria-pressed]="legacySelectedNumber === certificate.number">
                    <strong class="block text-sm text-slate-900">{{ certificate.holder || 'Titular sin dato' }}</strong>
                    <span class="block text-xs tabular-nums text-slate-600">Certificado N.º {{ certificate.number }} · Plan histórico {{ certificate.planCode || 'Sin dato' }} · Estado {{ legacyStatus(certificate.status) }}</span>
                  </button>
                </li>
              }
            </ul>
          }
        </div>
        @if (legacySelectedNumber) {
          <section class="border-t border-slate-200 pt-5" aria-labelledby="legacy-detail-title">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 id="legacy-detail-title" class="text-base font-semibold text-slate-900">Certificado histórico N.º {{ legacySelectedNumber }}</h3>
              <button type="button" class="btn-quiet" (click)="closeLegacyCertificate()">Cerrar detalle</button>
            </div>
            @if (legacyDetailLoading) {
              <p class="mt-3 text-sm text-slate-600" role="status">Cargando certificado…</p>
            } @else if (legacyDetailError) {
              <p class="alert-error mt-3" role="alert">{{ legacyDetailError }}</p>
            } @else if (legacyDetail; as certificate) {
              <div class="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                <p>Titular: {{ certificate.summary.holder || 'Sin dato' }}</p>
                <p>Estado: {{ legacyStatus(certificate.summary.status) }}</p>
                <p>Plan histórico: {{ certificate.summary.planCode || 'Sin dato' }}</p>
                <p>Ingreso: {{ certificate.joinedOn ? (certificate.joinedOn | date:'dd/MM/yyyy') : 'Sin dato' }}</p>
                <p>Domicilio: {{ certificate.address || 'Sin dato' }}</p>
                <p>Teléfono: {{ certificate.phone || 'Sin dato' }}</p>
              </div>
              <h4 class="mt-5 font-semibold text-slate-900">Integrantes</h4>
              @if (certificate.members.length === 0) {
                <p class="mt-2 text-sm text-slate-600">No hay integrantes registrados para este certificado.</p>
              } @else {
                <div class="table-wrap mt-2">
                  <table class="w-full min-w-[650px] text-left text-sm">
                    <thead><tr class="border-b border-slate-200 text-slate-600">
                      <th scope="col" class="px-3 py-3 font-medium">Secuencia</th>
                      <th scope="col" class="px-3 py-3 font-medium">Nombre</th>
                      <th scope="col" class="px-3 py-3 font-medium">DNI</th>
                      <th scope="col" class="px-3 py-3 font-medium">Nacimiento</th>
                      <th scope="col" class="px-3 py-3 font-medium">Vínculo (código)</th>
                      <th scope="col" class="px-3 py-3 font-medium">Estado</th>
                    </tr></thead>
                    <tbody>
                      @for (member of certificate.members; track member.sequence) {
                        <tr class="border-b border-slate-100 last:border-0">
                          <td class="px-3 py-3 tabular-nums">{{ member.sequence }}</td>
                          <td class="px-3 py-3">{{ member.name || 'Sin dato' }}</td>
                          <td class="px-3 py-3 tabular-nums">{{ member.documentNumber || 'Sin dato' }}</td>
                          <td class="px-3 py-3 tabular-nums">{{ member.birthDate ? (member.birthDate | date:'dd/MM/yyyy') : 'Sin dato' }}</td>
                          <td class="px-3 py-3">{{ member.relationshipCode || 'Sin dato' }}</td>
                          <td class="px-3 py-3">{{ legacyStatus(member.status) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            }
          </section>
        }
      </section>

      @if (loadingDetails) {
        <div class="panel p-4 sm:p-6" role="status">Cargando detalle de la familia…</div>
      }
      @if (detailError) {
        <div class="alert-error" role="alert">{{ detailError }}</div>
      }

      @if (view === 'details' && selectedFamily; as family) {
        <section class="panel space-y-6 p-4 sm:p-6" aria-label="Detalle de familia">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-3">
                <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-emerald-200 font-display text-xl italic text-moss" aria-hidden="true">LC</span>
                <div><p class="eyebrow tabular-nums">Familia #{{ family.id }}</p><h2 class="text-xl font-semibold text-slate-900">{{ titularName(family) }}</h2></div>
              </div>
              <p class="mt-3 text-sm text-slate-600">Plan: <strong class="text-ink">{{ planName(family.planId) }}</strong>
                @if (planStatus(family.planId) === false) { <span class="ml-1 text-amber-800">· Plan archivado</span> }
              </p>
              <p class="mt-2 text-sm text-slate-600">Elección funeraria:
                <span class="badge ml-1" [style.background-color]="family.funeralService ? null : '#fef3c7'"
                  [style.color]="family.funeralService ? null : '#92400e'">{{ family.funeralService ? funeralServiceLabel(family.funeralService) : 'Sin registrar' }}</span>
              </p>
              @if (!family.funeralService && canWrite) {
                <p class="mt-2 text-xs text-amber-800">Falta registrar la elección del titular.
                  <button type="button" class="font-semibold underline" (click)="open(family.id, 'edit')">Cargar elección</button>
                </p>
              }
            </div>
            <div class="flex flex-wrap gap-2">
              <a class="btn-primary" routerLink="/cuotas" [queryParams]="{familyId: family.id}">Ver cuotas</a>
              @if (canWrite) { <button type="button" class="btn-outline" (click)="open(family.id, 'edit')">Editar familia</button> }
              <button type="button" class="btn-quiet" (click)="close()">Cerrar</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="w-full min-w-[800px] text-left text-sm">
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
                    <td class="px-3 py-4">
                      <strong class="block font-medium text-slate-900">{{ member.name }}</strong>
                      <span class="badge mt-1">{{ relationshipLabel(member.relationship) }}</span>
                    </td>
                    <td class="px-3 py-4 tabular-nums">{{ member.dni }}</td>
                    <td class="whitespace-nowrap px-3 py-4 tabular-nums">
                      {{ member.birthDate | date:'dd/MM/yyyy' }}
                      @let memberAge = ageOn(member.birthDate);
                      @if (memberAge !== null) { <span class="block text-xs text-slate-600">{{ memberAge }} años</span> }
                    </td>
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
        <section class="panel space-y-6 p-4 sm:p-6" aria-label="Formulario de familia">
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
                    <option [ngValue]="plan.id">{{ plan.name }}{{ plan.active ? '' : ' (plan archivado)' }}</option>
                  }
                }
              </select>
              @if (loadingPlans) {
                <p class="text-xs text-slate-600">Cargando planes…</p>
              } @else if (!activePlansAvailable) {
                <p class="text-xs text-slate-600">No hay planes activos para nuevas familias.</p>
              }
            </div>
            <div class="field max-w-lg">
              <label for="family-funeral-service">Elección funeraria del titular *</label>
              <select id="family-funeral-service" name="funeralService" [(ngModel)]="draft.funeralService" [disabled]="saving" required>
                <option [ngValue]="null">Seleccioná parcela o cremación</option>
                <option value="PARCELA">Parcela</option>
                <option value="CREMACION">Cremación</option>
              </select>
              <p class="text-xs text-slate-600">El titular elige una opción para su grupo familiar.</p>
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
      <dialog #deleteDialog class="m-auto w-[min(92vw,31rem)] rounded-xl border border-slate-200 bg-white p-5 text-ink shadow-2xl backdrop:bg-black/60 sm:p-7"
        aria-labelledby="family-delete-title" (cancel)="deletingId !== null ? $event.preventDefault() : closeDelete()">
        @if (pendingDelete; as family) {
          <h2 id="family-delete-title" class="font-display text-2xl">Eliminar definitivamente a {{ titularName(family) }}</h2>
          <p class="mt-3 text-sm text-slate-700">Familia #{{ family.id }} · {{ family.members.length }} integrantes. Esto elimina el grupo y sus integrantes: <strong>no es un archivo y no se puede deshacer</strong>. Las familias con cuotas registradas no se pueden eliminar.</p>
          @if (checkingDeletion) { <p class="mt-3 text-sm" role="status">Verificando cuotas vinculadas…</p> }
          @if (deleteBlockReason) {
            <p class="alert-error mt-3" role="alert">{{ deleteBlockReason }}</p>
            <a class="btn-quiet mt-2" routerLink="/cuotas" [queryParams]="{familyId: family.id}" (click)="closeDelete()">Ver cuotas vinculadas</a>
          }
          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" class="btn-outline" (click)="closeDelete()" [disabled]="deletingId !== null">Cancelar</button>
            <button type="button" class="btn-primary !border-red-800 !bg-red-800" (click)="remove()"
              [disabled]="checkingDeletion || !!deleteBlockReason || deletingId !== null">{{ deletingId !== null ? 'Eliminando…' : 'Eliminar definitivamente' }}</button>
          </div>
        }
      </dialog>
    </section>
  `,
})
export class FamiliesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  @ViewChild('deleteDialog') private deleteDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('familySearch') private familySearch?: ElementRef<HTMLInputElement>;

  families: Family[] = [];
  visibleFamilies: Family[] = [];
  searchQuery = '';
  searchFocused = false;
  planFilter: number | null = null;
  totalMembers = 0;
  withoutChoice = 0;
  actionsFamilyId: number | null = null;
  pendingDelete: Family | null = null;
  checkingDeletion = false;
  deleteBlockReason = '';
  plans: Plan[] = [];
  private planNames = new Map<number, string>();
  private planStatuses = new Map<number, boolean>();
  selectedFamily: Family | null = null;
  draft: FamilyDraft = { planId: 0, funeralService: null, members: [this.blankMember('TITULAR')] };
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
  private readonly legacySearchRequests = new Subject<string>();
  private readonly legacyDetailRequests = new Subject<string | null>();
  legacyQuery = '';
  legacyResults: LegacyCertificateSummary[] = [];
  legacyLoading = false;
  legacyError = '';
  legacySelectedNumber: string | null = null;
  legacyDetail: LegacyCertificate | null = null;
  legacyDetailLoading = false;
  legacyDetailError = '';
  readonly today = this.localToday();

  get canWrite(): boolean { return this.auth.can(['ADMINISTRADOR', 'VENDEDOR']); }
  get activePlansAvailable(): boolean { return this.plans.some(plan => plan.active); }

  ngOnInit(): void {
    this.legacySearchRequests.pipe(
      switchMap(query => query
        ? timer(300).pipe(
            switchMap(() => this.api.get<LegacyCertificateSummary[]>(
              `/legacy/certificates/search?q=${encodeURIComponent(query)}&limit=50`)),
            catchError(error => {
              this.legacyError = apiError(error);
              return of([]);
            }),
          )
        : of([])),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(results => {
      this.legacyResults = results;
      this.legacyLoading = false;
      this.cdr.markForCheck();
    });
    this.legacyDetailRequests.pipe(
      switchMap(number => number
        ? this.api.get<LegacyCertificate>(`/legacy/certificates/${encodeURIComponent(number)}`).pipe(
            catchError(error => {
              this.legacyDetailError = apiError(error);
              return of(null);
            }),
          )
        : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(detail => {
      this.legacyDetail = detail;
      this.legacyDetailLoading = false;
      this.cdr.markForCheck();
    });
    const familyIdParam = this.route.snapshot.queryParamMap.get('familyId');
    const familyId = familyIdParam === null ? null : Number(familyIdParam);
    if (familyId !== null && Number.isSafeInteger(familyId) && familyId > 0) {
      this.searchQuery = `#${familyId}`;
      this.open(familyId, 'details');
    } else if (this.route.snapshot.queryParamMap.get('action') === 'create') {
      this.create();
    }
    this.loadFamilies();
    this.loadPlans();
  }

  setLegacySearch(value: string): void {
    this.legacyQuery = value;
    this.legacyResults = [];
    this.legacyError = '';
    const query = value.trim();
    this.legacyLoading = query.length >= 2;
    this.closeLegacyCertificate();
    this.legacySearchRequests.next(query.length >= 2 ? query : '');
  }

  selectLegacyCertificate(number: string): void {
    this.legacySelectedNumber = number;
    this.legacyDetail = null;
    this.legacyDetailError = '';
    this.legacyDetailLoading = true;
    this.legacyDetailRequests.next(number);
  }

  closeLegacyCertificate(): void {
    this.legacySelectedNumber = null;
    this.legacyDetail = null;
    this.legacyDetailError = '';
    this.legacyDetailLoading = false;
    this.legacyDetailRequests.next(null);
  }

  legacyStatus(status: string): string {
    return status === 'B' ? 'B · Baja' : status || 'Sin dato';
  }

  loadFamilies(): void {
    this.loading = true;
    this.error = '';
    this.api.get<Family[]>('/families').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: families => {
        this.families = families;
        this.updateMetrics();
        this.filterFamilies();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: error => { this.error = apiError(error); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  setSearch(value: string): void {
    this.searchQuery = value;
    this.filterFamilies();
  }
  setPlanFilter(value: number | null): void { this.planFilter = value; this.filterFamilies(); }
  closeSearch(): void {
    setTimeout(() => {
      if (this.destroyRef.destroyed) return;
      this.searchFocused = false;
      this.cdr.markForCheck();
    }, 100);
  }

  chooseFirst(event: Event): void {
    if (!this.searchFocused || !this.searchQuery.trim() || !this.visibleFamilies.length) return;
    event.preventDefault();
    this.selectSearchResult(this.visibleFamilies[0].id);
  }

  selectSearchResult(id: number): void {
    this.searchFocused = false;
    this.familySearch?.nativeElement.blur();
    this.open(id, 'details');
  }

  private updateMetrics(): void {
    let members = 0;
    let withoutChoice = 0;
    for (const family of this.families) {
      members += family.members.length;
      if (family.funeralService === null) withoutChoice++;
    }
    this.totalMembers = members;
    this.withoutChoice = withoutChoice;
  }

  private filterFamilies(): void {
    this.actionsFamilyId = null;
    const query = this.searchQuery.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es').trim().replace(/\s+/g, ' ');
    const dni = /^[\d.\s-]+$/.test(query) ? query.replace(/\D/g, '') : null;
    const groupId = /^#\d+$/.test(query) ? query.slice(1) : /^\d+$/.test(query) ? query : null;
    const words = query.split(' ');
    this.visibleFamilies = this.families.filter(family => {
      if (this.planFilter !== null && family.planId !== this.planFilter) return false;
      if (!query) return true;
      if (groupId && String(family.id).includes(groupId)) return true;
      if (query.startsWith('#')) return false;
      return family.members.some(member => {
        if (dni && member.dni.replace(/\D/g, '').includes(dni)) return true;
        const name = member.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
        return words.every(word => name.includes(word));
      });
    });
  }

  loadPlans(): void {
    this.loadingPlans = true;
    this.plansError = '';
    forkJoin({
      active: this.api.get<Plan[]>('/plans'),
      archived: this.api.get<Plan[]>('/plans?active=false'),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ active, archived }) => {
        this.plans = [...active, ...archived];
        this.planNames = new Map(this.plans.map(plan => [plan.id, plan.name]));
        this.planStatuses = new Map(this.plans.map(plan => [plan.id, plan.active]));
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
  planStatus(planId: number): boolean | undefined { return this.planStatuses.get(planId); }
  ageOn(birthDate: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > this.today) return null;
    const years = Number(this.today.slice(0, 4)) - Number(birthDate.slice(0, 4)) -
      (this.today.slice(5) < birthDate.slice(5) ? 1 : 0);
    return years >= 0 ? years : null;
  }
  toggleActions(id: number): void { this.actionsFamilyId = this.actionsFamilyId === id ? null : id; }
  funeralServiceLabel(service: FuneralService | null): string {
    if (service === 'PARCELA') return 'Parcela';
    if (service === 'CREMACION') return 'Cremación';
    return 'Sin elección registrada';
  }

  relationshipLabel(relationship: Relationship): string {
    switch (relationship) {
      case 'TITULAR': return 'Titular';
      case 'CONYUGE': return 'Cónyuge';
      case 'HIJO': return 'Hijo/a';
      case 'ADHERENTE': return 'Adherente';
    }
  }

  create(): void {
    this.actionsFamilyId = null;
    if (!this.canWrite) return;
    this.detailRequest++;
    this.loadingDetails = false;
    this.detailError = '';
    this.formError = '';
    this.success = '';
    this.selectedFamily = null;
    this.draft = { planId: 0, funeralService: null, members: [this.blankMember('TITULAR')] };
    this.view = 'create';
  }

  open(id: number, target: 'details' | 'edit'): void {
    this.actionsFamilyId = null;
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
          this.draft = { planId: family.planId, funeralService: family.funeralService, members: family.members.map(member => ({ ...member })) };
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
    if (this.formError || !this.draft.funeralService) return;
    const body: FamilyInput = {
      planId: this.draft.planId,
      funeralService: this.draft.funeralService,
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
        this.updateMetrics();
        this.filterFamilies();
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

  prepareDelete(family: Family): void {
    if (!this.canWrite || this.deletingId !== null) return;
    this.actionsFamilyId = null;
    this.pendingDelete = family;
    this.deleteBlockReason = '';
    this.checkingDeletion = true;
    this.deleteDialog?.nativeElement.showModal();
    this.api.get<Installment[]>(`/installments?familyId=${family.id}`)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: installments => {
          if (this.pendingDelete?.id !== family.id || !this.deleteDialog?.nativeElement.open) return;
          this.deleteBlockReason = installments.length
            ? 'Esta familia tiene cuotas registradas. No se puede eliminar sin perder el historial de cobros.'
            : '';
          this.checkingDeletion = false;
          this.cdr.markForCheck();
        },
        error: error => {
          if (this.pendingDelete?.id !== family.id || !this.deleteDialog?.nativeElement.open) return;
          this.deleteBlockReason = `No se pudieron verificar las cuotas. ${apiError(error)}`;
          this.checkingDeletion = false;
          this.cdr.markForCheck();
        },
      });
  }

  closeDelete(): void {
    if (this.deletingId !== null) return;
    this.deleteDialog?.nativeElement.close();
    this.pendingDelete = null;
    this.checkingDeletion = false;
    this.deleteBlockReason = '';
  }

  remove(): void {
    const family = this.pendingDelete;
    if (!this.canWrite || !family || this.checkingDeletion || this.deleteBlockReason || this.deletingId !== null) return;
    this.deletingId = family.id;
    this.api.delete(`/families/${family.id}`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.families = this.families.filter(item => item.id !== family.id);
        this.updateMetrics();
        this.filterFamilies();
        if (this.selectedFamily?.id === family.id) this.close();
        this.deletingId = null;
        this.closeDelete();
        this.success = 'Familia eliminada correctamente.';
        this.cdr.markForCheck();
      },
      error: error => {
        this.deleteBlockReason = apiError(error);
        this.deletingId = null;
        this.cdr.markForCheck();
      },
    });
  }

  private validate(): string {
    if (!this.draft.planId) return 'Seleccioná un plan para la familia.';
    if (this.draft.funeralService !== 'PARCELA' && this.draft.funeralService !== 'CREMACION') {
      return 'Seleccioná parcela o cremación según la elección del titular.';
    }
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
