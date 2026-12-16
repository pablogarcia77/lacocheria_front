import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectorRef, ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Subscription } from 'rxjs';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Family, Installment, Plan, Role } from '../../core/models';

const WRITE_ROLES: Role[] = ['ADMINISTRADOR', 'CONTADOR', 'COBRADOR'];
const STATUS_NAMES: Record<Installment['status'], string> = {
  PENDIENTE: 'Pendiente', PARCIAL: 'Pago parcial', PAGADA: 'Pagada',
};
const PERIOD_FORMAT = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' });

@Component({
  selector: 'app-billing-page',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-7xl space-y-7 pb-12">
      <header>
        <p class="eyebrow">Administración · Cobranza</p>
        <h1 class="page-title">Cuotas y pagos</h1>
        <p class="mt-2 text-sm text-slate-600">Consultá el estado de cada familia, sus pagos y los ajustes de tarifa.</p>
      </header>

      @if (pageError) {
        <div class="alert-error" role="alert">{{ pageError }} <button type="button" class="ml-3 underline" (click)="loadCatalog()">Reintentar</button></div>
      }
      @if (loadingCatalog) {
        <div class="panel" role="status">Cargando familias y planes…</div>
      } @else if (!pageError && !families.length) {
        <div class="empty-state">Todavía no hay familias registradas. Registrá una familia para empezar a gestionar cuotas.</div>
      } @else if (families.length) {
        <div class="grid gap-6 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)]">
          <aside class="panel space-y-4 self-start">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">Familia</h2>
              <p class="mt-1 text-sm text-slate-600">Seleccioná un grupo para consultar sus cuotas.</p>
            </div>
            <label class="field">
              <span>Grupo familiar</span>
              <select [ngModel]="selectedFamilyId" (ngModelChange)="selectFamily(+$event)">
                @for (family of families; track family.id) {
                  <option [ngValue]="family.id">{{ familyName(family) }} · #{{ family.id }}</option>
                }
              </select>
            </label>
            @if (selectedFamily) {
              <div class="border-t border-slate-200 pt-4 text-sm text-slate-600">
                <p><span class="font-medium text-slate-800">Plan:</span> {{ planName(selectedFamily.planId) }}</p>
                <p class="mt-1"><span class="font-medium text-slate-800">Integrantes:</span> {{ selectedFamily.members.length }}</p>
              </div>
            }
            @if (canWrite) {
              <form class="space-y-3 border-t border-slate-200 pt-4" (ngSubmit)="createInstallment()">
                <h3 class="font-semibold text-slate-900">Nueva cuota</h3>
                <label class="field">
                  <span>Período</span>
                  <input type="month" name="period" [(ngModel)]="newPeriod" required />
                </label>
                <p class="text-xs text-slate-600">El importe se calcula según la tarifa vigente para ese mes.</p>
                @if (createError) { <p class="alert-error" role="alert">{{ createError }}</p> }
                <button type="submit" class="btn-primary" [disabled]="creating || !selectedFamilyId || !newPeriod">
                  {{ creating ? 'Creando…' : 'Crear cuota' }}
                </button>
              </form>
            }
          </aside>

          <div class="space-y-6 min-w-0">
            <section class="panel space-y-4">
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 class="text-lg font-semibold text-slate-900">Cuotas de {{ selectedFamily ? familyName(selectedFamily) : 'la familia' }}</h2>
                  <p class="mt-1 text-sm text-slate-600">Importes en pesos argentinos.</p>
                </div>
                @if (selectedFamilyId) {
                  <button type="button" class="btn-quiet" (click)="loadInstallments(selectedFamilyId)">Actualizar</button>
                }
              </div>
              @if (listError) { <div class="alert-error" role="alert">{{ listError }}</div> }
              @if (loadingList) {
                <p role="status" class="text-sm text-slate-600">Cargando cuotas…</p>
              } @else if (!listError && !installments.length) {
                <div class="empty-state">Esta familia todavía no tiene cuotas.</div>
              } @else if (installments.length) {
                <div class="table-wrap">
                  <table class="w-full text-left text-sm">
                    <thead><tr class="border-b border-slate-200 text-slate-600">
                      <th scope="col" class="p-3">Período</th>
                      <th scope="col" class="p-3">Estado</th>
                      <th scope="col" class="p-3 text-right">Importe</th>
                      <th scope="col" class="p-3 text-right">Pagado</th>
                      <th scope="col" class="p-3 text-right">Saldo</th>
                      <th scope="col" class="p-3">Detalle</th>
                    </tr></thead>
                    <tbody>
                      @for (item of installments; track item.id) {
                        <tr class="border-b border-slate-100 last:border-0" [class.bg-slate-50]="selectedInstallment?.id === item.id">
                          <td class="p-3 font-medium text-slate-900">{{ periodName(item.period) }}</td>
                          <td class="p-3"><span class="badge">{{ statusName(item.status) }}</span></td>
                          <td class="p-3 text-right whitespace-nowrap">{{ item.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td>
                          <td class="p-3 text-right whitespace-nowrap">{{ item.paidAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td>
                          <td class="p-3 text-right whitespace-nowrap">{{ balance(item) | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td>
                          <td class="p-3"><button type="button" class="btn-quiet" (click)="selectInstallment(item.id)">Ver detalle</button></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </section>

            @if (detailError) { <div class="alert-error" role="alert">{{ detailError }}</div> }
            @if (loadingDetail) {
              <div class="panel" role="status">Cargando detalle de la cuota…</div>
            } @else if (selectedInstallment; as installment) {
              <section class="panel space-y-6">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p class="eyebrow">Cuota #{{ installment.id }}</p>
                    <h2 class="text-xl font-semibold text-slate-900">{{ periodName(installment.period) }}</h2>
                    <p class="mt-1 text-sm text-slate-600">Vencimiento: {{ installment.dueDate | date:'dd/MM/yyyy':'':'es-AR' }}</p>
                  </div>
                  <span class="badge">{{ statusName(installment.status) }}</span>
                </div>
                <div class="grid gap-3 text-sm sm:grid-cols-3">
                  <div class="rounded-lg bg-slate-50 p-4"><p class="text-slate-600">Importe</p><p class="mt-1 text-lg font-semibold text-slate-900">{{ installment.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p></div>
                  <div class="rounded-lg bg-slate-50 p-4"><p class="text-slate-600">Pagado</p><p class="mt-1 text-lg font-semibold text-slate-900">{{ installment.paidAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p></div>
                  <div class="rounded-lg bg-slate-50 p-4"><p class="text-slate-600">Saldo</p><p class="mt-1 text-lg font-semibold text-slate-900">{{ balance(installment) | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p></div>
                </div>
                @if (installment.paidAmount > installment.amount) {
                  <p class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="note">
                    Los pagos históricos superan el importe ajustado en
                    {{ installment.paidAmount - installment.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}.
                    No hay saldo pendiente; los recibos originales se conservan.
                  </p>
                }

                @if (canWrite && installment.status !== 'PAGADA' && balance(installment) > 0) {
                  <form class="space-y-4 border-t border-slate-200 pt-5" (ngSubmit)="addPayment()">
                    <h3 class="font-semibold text-slate-900">Registrar pago</h3>
                    <p class="text-sm text-slate-600">Se aceptan pagos atrasados a partir del primer día del período facturado, sin límite en el mes de pago.</p>
                    <div class="grid gap-4 sm:grid-cols-3">
                      <label class="field"><span>Importe ($)</span><input type="number" name="amount" min="0.01" [max]="balance(installment)" step="0.01" [(ngModel)]="paymentAmount" required /></label>
                      <label class="field"><span>Fecha de pago</span><input type="date" name="paymentDate" [min]="installment.period + '-01'" [(ngModel)]="paymentDate" required /></label>
                      <label class="field"><span>Referencia / recibo</span><input type="text" name="reference" [(ngModel)]="paymentReference" required /></label>
                    </div>
                    @if (paymentError) { <p class="alert-error" role="alert">{{ paymentError }}</p> }
                    <button type="submit" class="btn-primary" [disabled]="paying || !paymentAmount || !paymentDate || !paymentReference.trim()">{{ paying ? 'Registrando…' : 'Registrar pago' }}</button>
                  </form>
                }

                <div class="border-t border-slate-200 pt-5">
                  <h3 class="font-semibold text-slate-900">Historial de pagos</h3>
                  @if (!installment.payments.length) {
                    <p class="mt-3 text-sm text-slate-600">No se registraron pagos para esta cuota.</p>
                  } @else {
                    <div class="table-wrap mt-3">
                      <table class="w-full text-left text-sm">
                        <thead><tr class="border-b border-slate-200 text-slate-600"><th scope="col" class="p-3">Fecha</th><th scope="col" class="p-3">Referencia</th><th scope="col" class="p-3 text-right">Importe</th></tr></thead>
                        <tbody>@for (payment of installment.payments; track payment.id) {
                          <tr class="border-b border-slate-100 last:border-0"><td class="p-3 whitespace-nowrap">{{ payment.paymentDate | date:'dd/MM/yyyy':'':'es-AR' }}</td><td class="p-3">{{ payment.reference }}</td><td class="p-3 text-right whitespace-nowrap">{{ payment.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td></tr>
                        }</tbody>
                      </table>
                    </div>
                  }
                </div>

                <div class="border-t border-slate-200 pt-5">
                  <h3 class="font-semibold text-slate-900">Ajustes de importe</h3>
                  @if (!installment.amountChanges.length) {
                    <p class="mt-3 text-sm text-slate-600">Esta cuota no tiene ajustes de tarifa.</p>
                  } @else {
                    <div class="table-wrap mt-3">
                      <table class="w-full text-left text-sm">
                        <thead><tr class="border-b border-slate-200 text-slate-600"><th scope="col" class="p-3">Fecha del ajuste</th><th scope="col" class="p-3">Tarifa</th><th scope="col" class="p-3 text-right">Anterior</th><th scope="col" class="p-3 text-right">Nuevo</th></tr></thead>
                        <tbody>@for (change of installment.amountChanges; track change.id) {
                          <tr class="border-b border-slate-100 last:border-0"><td class="p-3 whitespace-nowrap">{{ change.changedAt | date:'dd/MM/yyyy HH:mm':'':'es-AR' }}</td><td class="p-3">#{{ change.tariffId }}</td><td class="p-3 text-right whitespace-nowrap">{{ change.oldAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td><td class="p-3 text-right whitespace-nowrap">{{ change.newAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td></tr>
                        }</tbody>
                      </table>
                    </div>
                  }
                </div>
              </section>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class BillingPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly periodLabels = new Map<string, string>();
  private catalogRequest?: Subscription;
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private createRequest?: Subscription;
  private paymentRequest?: Subscription;

  families: Family[] = [];
  plans: Plan[] = [];
  installments: Installment[] = [];
  selectedFamilyId: number | null = null;
  selectedInstallment: Installment | null = null;
  newPeriod = this.localDate().slice(0, 7);
  paymentAmount: number | null = null;
  paymentDate = this.localDate();
  paymentReference = '';
  loadingCatalog = false;
  loadingList = false;
  loadingDetail = false;
  creating = false;
  paying = false;
  pageError = '';
  listError = '';
  detailError = '';
  createError = '';
  paymentError = '';

  get canWrite(): boolean { return this.auth.can(WRITE_ROLES); }
  get selectedFamily(): Family | undefined { return this.families.find(family => family.id === this.selectedFamilyId); }

  ngOnInit(): void { this.loadCatalog(); }
  ngOnDestroy(): void {
    this.catalogRequest?.unsubscribe();
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.createRequest?.unsubscribe();
    this.paymentRequest?.unsubscribe();
  }

  loadCatalog(): void {
    this.catalogRequest?.unsubscribe();
    this.loadingCatalog = true;
    this.pageError = '';
    this.catalogRequest = forkJoin({ families: this.api.get<Family[]>('/families'), plans: this.api.get<Plan[]>('/plans') }).subscribe({
      next: ({ families, plans }) => {
        this.families = families;
        this.plans = plans;
        this.loadingCatalog = false;
        this.cdr.markForCheck();
        if (families.length) {
          const id = families.some(family => family.id === this.selectedFamilyId) ? this.selectedFamilyId! : families[0].id;
          this.selectFamily(id);
        } else {
          this.listRequest?.unsubscribe();
          this.detailRequest?.unsubscribe();
          this.selectedFamilyId = null;
          this.selectedInstallment = null;
          this.installments = [];
        }
      },
      error: error => { this.pageError = apiError(error); this.loadingCatalog = false; this.cdr.markForCheck(); },
    });
  }

  selectFamily(id: number): void {
    if (!this.families.some(family => family.id === id)) return;
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.createRequest?.unsubscribe();
    this.paymentRequest?.unsubscribe();
    this.creating = false;
    this.paying = false;
    this.selectedFamilyId = id;
    this.selectedInstallment = null;
    this.installments = [];
    this.detailError = '';
    this.createError = '';
    this.paymentError = '';
    this.loadInstallments(id);
  }

  loadInstallments(familyId: number, detailId?: number): void {
    if (familyId !== this.selectedFamilyId) return;
    this.listRequest?.unsubscribe();
    this.loadingList = true;
    this.listError = '';
    this.listRequest = this.api.get<Installment[]>(`/installments?familyId=${encodeURIComponent(familyId)}`).subscribe({
      next: installments => {
        this.installments = installments;
        this.loadingList = false;
        this.cdr.markForCheck();
        if (detailId !== undefined) this.selectInstallment(detailId);
        else if (this.selectedInstallment) {
          const current = installments.find(item => item.id === this.selectedInstallment?.id);
          if (current) this.selectInstallment(current.id);
          else this.selectedInstallment = null;
        }
      },
      error: error => { this.listError = apiError(error); this.loadingList = false; this.cdr.markForCheck(); },
    });
  }

  selectInstallment(id: number): void {
    if (!this.installments.some(item => item.id === id)) return;
    this.detailRequest?.unsubscribe();
    this.selectedInstallment = null;
    this.loadingDetail = true;
    this.detailError = '';
    this.paymentError = '';
    this.detailRequest = this.api.get<Installment>(`/installments/${id}`).subscribe({
      next: installment => {
        this.selectedInstallment = installment;
        this.loadingDetail = false;
        this.cdr.markForCheck();
        this.paymentAmount = null;
        this.paymentReference = '';
        this.paymentDate = this.localDate() < `${installment.period}-01` ? `${installment.period}-01` : this.localDate();
      },
      error: error => { this.detailError = apiError(error); this.loadingDetail = false; },
    });
  }

  createInstallment(): void {
    if (!this.canWrite || this.creating || !this.selectedFamilyId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(this.newPeriod)) return;
    const familyId = this.selectedFamilyId;
    this.createError = '';
    this.creating = true;
    this.createRequest = this.api.post<Installment>('/installments', { familyId, period: this.newPeriod }).subscribe({
      next: installment => { this.creating = false; this.loadInstallments(familyId, installment.id); this.cdr.markForCheck(); },
      error: error => { this.createError = apiError(error); this.creating = false; this.cdr.markForCheck(); },
    });
  }

  addPayment(): void {
    const installment = this.selectedInstallment;
    if (!this.canWrite || this.paying || !installment || installment.status === 'PAGADA') return;
    const amount = Number(this.paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > this.balance(installment) || !/^\d{4}-\d{2}-\d{2}$/.test(this.paymentDate) || this.paymentDate < `${installment.period}-01` || !this.paymentReference.trim()) {
      this.paymentError = 'Ingresá un importe válido que no supere el saldo, una fecha desde el inicio del período y una referencia.';
      return;
    }
    this.paymentError = '';
    this.paying = true;
    this.paymentRequest = this.api.post<Installment>(`/installments/${installment.id}/payments`, {
      amount, paymentDate: this.paymentDate, reference: this.paymentReference.trim(),
    }).subscribe({
      next: updated => {
        this.paying = false;
        this.paymentAmount = null;
        this.paymentReference = '';
        this.selectedInstallment = updated;
        this.installments = this.installments.map(item => item.id === updated.id ? updated : item);
        this.cdr.markForCheck();
      },
      error: error => { this.paymentError = apiError(error); this.paying = false; this.cdr.markForCheck(); },
    });
  }

  familyName(family: Family): string { return family.members.find(member => member.relationship === 'TITULAR')?.name || `Familia ${family.id}`; }
  planName(id: number): string { return this.plans.find(plan => plan.id === id)?.name || `Plan #${id}`; }
  balance(item: Installment): number { return Math.max(0, Math.round((item.amount - item.paidAmount) * 100) / 100); }
  statusName(status: Installment['status']): string { return STATUS_NAMES[status]; }
  periodName(period: string): string {
    let label = this.periodLabels.get(period);
    if (!label) {
      const [year, month] = period.split('-').map(Number);
      label = PERIOD_FORMAT.format(new Date(year, month - 1, 1));
      this.periodLabels.set(period, label);
    }
    return label;
  }
  private localDate(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
}

