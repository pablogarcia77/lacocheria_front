import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectorRef, ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Family, Installment, Payment, PaymentMethod, Plan, Role } from '../../core/models';
import { balance, changeDue, coverage, debt, FamilyCoverage, latestPaymentDate, oldestOutstanding, validMoney, validPaymentDate } from './billing-calculations';

const WRITE_ROLES: Role[] = ['ADMINISTRADOR', 'CONTADOR', 'COBRADOR'];
const METHODS: { value: PaymentMethod; label: string; key: string }[] = [
  { value: 'EFECTIVO', label: 'Efectivo', key: '1' },
  { value: 'TRANSFERENCIA', label: 'Transferencia', key: '2' },
  { value: 'DEBITO', label: 'Débito', key: '3' },
  { value: 'CREDITO', label: 'Crédito', key: '4' },
];
const PERIOD_FORMAT = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' });
const MONEY_FORMAT = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

@Component({
  selector: 'app-billing-page',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-7xl space-y-4 pb-10">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div><p class="eyebrow">Administración · Cobranza</p><h1 class="page-title">Cuotas y pagos</h1></div>
        @if (canWrite && selectedFamilyId) {
          <button type="button" class="btn-outline" (click)="openCreate()">+ Nueva cuota</button>
        }
      </header>

      @if (pageError) { <div class="alert-error" role="alert">{{ pageError }} <button type="button" class="underline" (click)="loadCatalog()">Reintentar</button></div> }
      @if (loadingCatalog) { <div class="panel p-4 text-sm" role="status">Cargando familias y planes…</div> }
      @else if (!pageError && !families.length) { <div class="empty-state">Todavía no hay familias registradas.</div> }
      @else if (families.length) {
        <div class="panel p-4 sm:p-5">
          <label class="field" for="family-search">Buscar familia · apellido, DNI o número de grupo</label>
          <div class="mt-2 flex flex-wrap gap-2">
            <input #searchInput id="family-search" type="search" class="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-2 focus:outline-emerald-200"
              [ngModel]="familyQuery" (ngModelChange)="updateSearch($event)" (focus)="searchFocused=true" (blur)="closeSearch()"
              (keydown.enter)="chooseFirst($event)" (keydown.escape)="searchFocused=false"
              placeholder="Ej. García, 12345678, #42" autocomplete="off" aria-controls="family-results" [attr.aria-expanded]="searchFocused && !!familyQuery.trim()" />
            <span class="self-center text-xs text-slate-500">/ o Ctrl+K</span>
          </div>
          @if (searchFocused && familyQuery.trim()) {
            <div id="family-results" class="mt-2 border-t border-slate-200 pt-2" aria-live="polite">
              @if (matchingFamilies.length) {
                <p class="mb-1 text-xs text-slate-600">{{ matchingFamilies.length }} {{ matchingFamilies.length === 1 ? 'resultado' : 'resultados' }} · Enter selecciona el primero</p>
                <div class="max-h-56 overflow-y-auto">
                  @for (family of matchingFamilies; track family.id) {
                    <button type="button" class="flex w-full items-center rounded-lg px-3 py-2 text-left hover:bg-emerald-50 focus:bg-emerald-50" (mousedown)="$event.preventDefault()" (click)="selectFamily(family.id)">
                      <span class="min-w-0">
                        <strong class="block text-sm font-semibold text-ink">{{ familyName(family) }}</strong>
                        <span class="block text-xs text-slate-600">Grupo #{{ family.id }} · {{ family.members.length }} {{ family.members.length === 1 ? 'integrante' : 'integrantes' }}</span>
                      </span>
                    </button>
                  }
                </div>
              } @else { <p class="py-2 text-sm text-slate-600">Sin resultados para “{{ familyQuery }}”. Revisá el apellido, DNI o número.</p> }
            </div>
          }
        </div>

        @if (selectedFamily; as family) {
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm"
            [class.border-red-200]="!loadingList && !listError && familyCoverage.tone === 'late'" [class.bg-red-50]="!loadingList && !listError && familyCoverage.tone === 'late'"
            [class.border-amber-200]="!loadingList && !listError && familyCoverage.tone === 'warning'" [class.bg-amber-50]="!loadingList && !listError && familyCoverage.tone === 'warning'"
            [class.border-emerald-200]="!loadingList && !listError && familyCoverage.tone === 'good'" [class.bg-emerald-50]="!loadingList && !listError && familyCoverage.tone === 'good'"
            [class.border-slate-200]="loadingList || !!listError || familyCoverage.tone === 'neutral'" [class.bg-slate-50]="loadingList || !!listError || familyCoverage.tone === 'neutral'" role="status">
            <div><strong class="text-ink">{{ familyName(family) }}</strong> <span class="text-slate-600">· Grupo #{{ family.id }}</span></div>
            <strong [class.text-red-800]="!loadingList && !listError && familyCoverage.tone === 'late'">{{ loadingList ? 'Consultando cuotas…' : listError ? 'Estado de cuotas no disponible' : familyCoverage.label }}</strong>
          </div>
          @if (!loadingList && !listError) {
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div class="panel p-3"><p class="text-xs text-slate-600">Deuda registrada</p><p class="mt-1 text-lg font-semibold tabular-nums">{{ totalDebt | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p></div>
            <div class="panel p-3"><p class="text-xs text-slate-600">Saldo seleccionado</p><p class="mt-1 text-lg font-semibold tabular-nums">{{ (selectedInstallment ? balance(selectedInstallment) : 0) | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p></div>
            <div class="panel p-3"><p class="text-xs text-slate-600">Último pago</p><p class="mt-1 text-sm font-semibold">{{ lastPayment ? (lastPayment | date:'dd/MM/yyyy':'':'es-AR') : 'Sin pagos' }}</p></div>
            <div class="panel p-3"><p class="text-xs text-slate-600">Integrantes · plan</p><p class="mt-1 text-sm font-semibold">{{ family.members.length }} · {{ planName(family.planId) }}</p></div>
          </div>
          }
          <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)]">
            <section class="panel min-w-0 p-3 sm:p-4" aria-label="Cuotas registradas">
              <div class="mb-2 flex items-center justify-between gap-2"><h2 class="font-semibold">Cuotas registradas</h2><button type="button" class="btn-quiet" (click)="loadInstallments(family.id)" [disabled]="paying || loadingList">Actualizar</button></div>
              @if (listError) { <div class="alert-error" role="alert">{{ listError }}</div> }
              @if (loadingList) { <p class="py-4 text-sm text-slate-600" role="status">Cargando cuotas…</p> }
              @else if (!listError && !installments.length) { <p class="py-4 text-sm text-slate-600">Esta familia todavía no tiene cuotas registradas.</p> }
              @else if (!listError && installments.length) {
                <div class="table-wrap"><table class="w-full text-sm">
                  <thead><tr><th scope="col">Período</th><th scope="col">Estado</th><th scope="col" class="text-right">Importe</th><th scope="col" class="text-right">Pagado</th><th scope="col" class="text-right">Saldo</th><th scope="col">Acción</th></tr></thead>
                  <tbody>@for (item of installments; track item.id) {
                    <tr [class.bg-emerald-50]="selectedInstallment?.id === item.id" [attr.aria-selected]="selectedInstallment?.id === item.id">
                      <td class="whitespace-nowrap font-medium">{{ periodName(item.period) }}</td>
                      <td><span class="badge whitespace-nowrap" [style.background-color]="isOverdue(item) ? '#fee2e2' : item.status === 'PARCIAL' ? '#fef3c7' : item.status === 'PENDIENTE' ? '#f1f5f9' : null" [style.color]="isOverdue(item) ? '#991b1b' : item.status === 'PARCIAL' ? '#92400e' : item.status === 'PENDIENTE' ? '#334155' : null">{{ statusName(item) }}</span></td>
                      <td class="whitespace-nowrap text-right tabular-nums">{{ item.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td>
                      <td class="whitespace-nowrap text-right tabular-nums">{{ item.paidAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td>
                      <td class="whitespace-nowrap text-right font-semibold tabular-nums">{{ balance(item) | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td>
                      <td><button type="button" class="btn-quiet" [disabled]="paying" (click)="selectInstallment(item.id)" [attr.aria-label]="'Seleccionar cuota ' + periodName(item.period)">Seleccionar</button></td>
                    </tr>
                  }</tbody>
                </table></div>
              }
            </section>

            @if (!loadingList && !listError) {
            <section class="panel min-w-0 p-4" aria-label="Cobro de cuota">
              @if (detailError) { <div class="alert-error" role="alert">{{ detailError }}</div> }
              @if (loadingDetail) { <p role="status" class="text-sm">Cargando detalle…</p> }
              @else if (selectedInstallment; as installment) {
                <div class="flex items-start justify-between gap-2"><div><p class="eyebrow">Cuota #{{ installment.id }}</p><h2 class="text-lg font-semibold">{{ periodName(installment.period) }}</h2><p class="text-xs text-slate-600">Vence {{ installment.dueDate | date:'dd/MM/yyyy':'':'es-AR' }}</p></div><span class="badge" [style.background-color]="isOverdue(installment) ? '#fee2e2' : installment.status === 'PARCIAL' ? '#fef3c7' : installment.status === 'PENDIENTE' ? '#f1f5f9' : null" [style.color]="isOverdue(installment) ? '#991b1b' : installment.status === 'PARCIAL' ? '#92400e' : installment.status === 'PENDIENTE' ? '#334155' : null">{{ statusName(installment) }}</span></div>
                <div class="mt-3 rounded-lg bg-ivory p-3"><span class="text-xs text-slate-600">Saldo por cobrar</span><strong class="ml-2 text-xl tabular-nums">{{ balance(installment) | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</strong></div>
                @if (installment.paidAmount > installment.amount) { <p class="mt-2 text-xs text-amber-800" role="note">Los pagos históricos superan el importe ajustado en {{ installment.paidAmount - installment.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}. No hay saldo pendiente; los recibos originales se conservan.</p> }
                @if (canWrite && balance(installment) > 0) {
                  <form class="mt-4 space-y-3 border-t border-slate-200 pt-4" novalidate (ngSubmit)="addPayment()">
                    <h3 class="text-sm font-semibold">Registrar pago · una cuota</h3>
                    <fieldset [disabled]="paying"><legend class="mb-2 text-xs font-semibold text-slate-600">Medio de pago · teclas Alt+1 a Alt+4</legend><div class="grid grid-cols-2 gap-2">
                      @for (method of methods; track method.value) {
                        <button type="button" class="rounded-lg border px-2 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-emerald-700" [class.border-emerald-700]="paymentMethod === method.value" [class.bg-emerald-50]="paymentMethod === method.value" [class.border-slate-200]="paymentMethod !== method.value" (click)="paymentMethod=method.value; paymentError=''" [attr.aria-pressed]="paymentMethod === method.value">{{ method.label }}</button>
                      }
                    </div></fieldset>
                    <div class="grid gap-2 sm:grid-cols-2">
                      <label class="field"><span>Importe ($)</span><input type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" [(ngModel)]="paymentAmount" [disabled]="paying" /></label>
                      <div class="flex items-end"><button type="button" class="btn-outline w-full" [disabled]="paying" (click)="paymentAmount=balance(installment); paymentError=''">Cobrar saldo completo</button></div>
                    </div>
                    @if (paymentMethod === 'EFECTIVO') {
                      <label class="field"><span>Recibido en efectivo ($)</span><input type="number" name="received" min="0" step="0.01" inputmode="decimal" [(ngModel)]="receivedAmount" [disabled]="paying" /></label>
                      <p class="rounded-lg bg-ivory px-3 py-2 text-sm">Vuelto: <strong class="tabular-nums">{{ cashChange !== null && cashChange >= 0 ? (cashChange | currency:'ARS':'symbol':'1.2-2':'es-AR') : '—' }}</strong></p>
                    }
                    <label class="field"><span>{{ paymentMethod === 'EFECTIVO' ? 'Referencia interna (opcional)' : 'Referencia / comprobante (obligatorio)' }}</span><input type="text" name="reference" [(ngModel)]="paymentReference" [disabled]="paying" [placeholder]="paymentMethod === 'EFECTIVO' ? 'Se genera al cobrar' : 'Número de operación o comprobante'" /></label>
                    <button type="button" class="text-xs font-semibold text-moss underline" (click)="showPaymentDate=!showPaymentDate" [disabled]="paying" [attr.aria-expanded]="showPaymentDate">{{ showPaymentDate ? 'Ocultar fecha' : 'Cambiar fecha de pago' }}</button>
                    @if (showPaymentDate) { <label class="field"><span>Fecha de pago</span><input type="date" name="paymentDate" [min]="installment.period + '-01'" [(ngModel)]="paymentDate" [disabled]="paying" /></label> }
                    @else { <p class="text-xs text-slate-600">Fecha de pago: {{ paymentDate | date:'dd/MM/yyyy':'':'es-AR' }}</p> }
                    @if (paymentError) { <p class="alert-error" role="alert">{{ paymentError }}</p> }
                    <button type="submit" class="btn-primary w-full disabled:!border-slate-300 disabled:!bg-slate-200 disabled:!text-slate-700 disabled:!opacity-100" [disabled]="paying">{{ paying ? 'Registrando pago…' : 'Confirmar pago' }}</button>
                    @if (paying) { <p role="status" class="text-xs text-slate-600">Guardando el pago. No cierres esta pantalla.</p> }
                  </form>
                }
                <div class="mt-4 border-t border-slate-200 pt-3"><h3 class="text-sm font-semibold">Historial de pagos</h3>
                  @if (printError) { <p class="alert-error mt-2" role="alert">{{ printError }}</p> }
                  @if (!installment.payments.length) { <p class="mt-2 text-xs text-slate-600">Sin pagos registrados para esta cuota.</p> }
                  @else { <div class="table-wrap mt-2"><table class="w-full text-xs"><thead><tr><th scope="col">Fecha</th><th scope="col">Medio</th><th scope="col">Referencia</th><th scope="col" class="text-right">Importe</th><th scope="col">Acción</th></tr></thead><tbody>
                    @for (payment of installment.payments; track payment.id) { <tr><td class="whitespace-nowrap">{{ payment.paymentDate | date:'dd/MM/yyyy':'':'es-AR' }}</td><td>{{ methodName(payment.method) }}</td><td class="break-all">{{ payment.reference }}</td><td class="whitespace-nowrap text-right tabular-nums">{{ payment.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td><td><button type="button" class="btn-quiet" (click)="printReceipt(payment, installment)" [attr.aria-label]="'Reimprimir constancia del pago ' + payment.id">Reimprimir</button></td></tr> }
                  </tbody></table></div> }
                </div>
                @if (installment.amountChanges.length) { <details class="mt-3 border-t border-slate-200 pt-3 text-xs"><summary class="cursor-pointer font-semibold">Ajustes de importe ({{ installment.amountChanges.length }})</summary><div class="table-wrap mt-2"><table><thead><tr><th>Fecha</th><th>Tarifa</th><th class="text-right">Anterior</th><th class="text-right">Nuevo</th></tr></thead><tbody>@for (change of installment.amountChanges; track change.id) { <tr><td>{{ change.changedAt | date:'dd/MM/yyyy HH:mm':'':'es-AR' }}</td><td>#{{ change.tariffId }}</td><td class="text-right tabular-nums">{{ change.oldAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td><td class="text-right tabular-nums">{{ change.newAmount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</td></tr> }</tbody></table></div></details> }
              } @else { <p class="py-6 text-sm text-slate-600">Seleccioná una cuota para ver el detalle y registrar un pago.</p> }
            </section>
            }
          </div>
        } @else if (!loadingCatalog) { <div class="panel p-6 text-sm text-slate-600">Buscá una familia por apellido, DNI o número de grupo para comenzar.</div> }
      }

      <dialog #createDialog class="m-auto w-[min(92vw,26rem)] rounded-xl border border-slate-200 bg-white p-5 shadow-xl backdrop:bg-black/40" (cancel)="onCreateCancel($event)" (close)="onCreateClose()" aria-modal="true" aria-labelledby="new-installment-title">
        <form novalidate (ngSubmit)="createInstallment()" class="space-y-4">
          <div class="flex items-center justify-between"><h2 id="new-installment-title" class="text-lg font-semibold">Nueva cuota</h2><button type="button" class="btn-quiet" [disabled]="creating" (click)="closeCreate()" aria-label="Cerrar">✕</button></div>
          <p class="text-sm text-slate-600">El importe se calcula según la tarifa vigente para ese mes.</p>
          <label class="field"><span>Período</span><input type="month" name="period" [(ngModel)]="newPeriod" [disabled]="creating" autofocus /></label>
          @if (createError) { <p class="alert-error" role="alert">{{ createError }}</p> }
          <button type="submit" class="btn-primary w-full" [disabled]="creating">{{ creating ? 'Creando…' : 'Crear cuota' }}</button>
        </form>
      </dialog>
      <dialog #completionDialog class="m-auto w-[min(92vw,28rem)] rounded-xl border border-slate-200 bg-white p-5 shadow-xl backdrop:bg-black/40" (cancel)="$event.preventDefault(); nextClient()" aria-modal="true" aria-labelledby="payment-done-title">
        @if (completedPayment; as completed) {
          <h2 id="payment-done-title" class="text-xl font-semibold">Pago registrado</h2>
          <p class="mt-2 text-sm text-slate-600">Constancia interna #{{ completed.payment.id }} · {{ familyName(completed.family) }} · {{ periodName(completed.installment.period) }}</p>
          <p class="mt-3 text-xl font-semibold tabular-nums">{{ completed.payment.amount | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p>
          @if (completed.change !== null) { <p class="mt-1 text-sm">Vuelto: {{ completed.change | currency:'ARS':'symbol':'1.2-2':'es-AR' }}</p> }
          @if (printError) { <p class="alert-error mt-3" role="alert">{{ printError }}</p> }
          <div class="mt-5 flex flex-wrap gap-2"><button type="button" class="btn-primary" (click)="printReceipt(completed.payment, completed.installment, completed.family)">Imprimir constancia</button><button type="button" class="btn-outline" (click)="nextClient()">Siguiente cliente</button></div>
        }
      </dialog>
      @if (printError && !selectedFamilyId && !completedPayment) { <div class="alert-error" role="alert">{{ printError }}</div> }
    </section>
  `,
})
export class BillingPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  @ViewChild('searchInput') private searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('createDialog') private createDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('completionDialog') private completionDialog?: ElementRef<HTMLDialogElement>;
  private catalogRequest?: Subscription;
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private createRequest?: Subscription;
  private paymentRequest?: Subscription;
  readonly methods = METHODS;
  readonly balance = balance;
  today = this.localDate();
  families: Family[] = [];
  plans: Plan[] = [];
  installments: Installment[] = [];
  selectedFamilyId: number | null = null;
  selectedInstallment: Installment | null = null;
  familyQuery = '';
  searchFocused = false;
  newPeriod = this.today.slice(0, 7);
  paymentAmount: number | null = null;
  receivedAmount: number | null = null;
  paymentMethod: PaymentMethod = 'EFECTIVO';
  paymentDate = this.today;
  paymentReference = '';
  showPaymentDate = false;
  completedPayment: { payment: Payment; installment: Installment; family: Family; change: number | null } | null = null;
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
  printError = '';
  private readonly periodLabels = new Map<string, string>();
  private familySearchIndex: { family: Family; text: string; dnis: string[] }[] = [];
  private requestedFamilyId: number | null = null;

  get canWrite(): boolean { return this.auth.can(WRITE_ROLES); }
  get selectedFamily(): Family | undefined { return this.families.find(family => family.id === this.selectedFamilyId); }
  matchingFamilies: Family[] = [];
  updateSearch(value: string): void {
    this.familyQuery = value;
    const query = value.trim().toLocaleLowerCase('es-AR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const idQuery = query.replace(/^#/, '');
    const exactGroup = /^\d+$/.test(idQuery) ? Number(idQuery) : null;
    const dniQuery = /^[\d.\s-]+$/.test(query) ? query.replace(/\D/g, '') : '';
    const matches: Family[] = [];
    if (query) for (const entry of this.familySearchIndex) {
      if (entry.family.id === exactGroup) matches.unshift(entry.family);
      else if (String(entry.family.id).includes(idQuery) || entry.text.includes(query) ||
        (dniQuery && entry.dnis.some(dni => dni.includes(dniQuery)))) matches.push(entry.family);
    }
    this.matchingFamilies = matches;
  }
  familyCoverage: FamilyCoverage = { label: 'Sin cuotas registradas', tone: 'neutral' };
  totalDebt = 0;
  lastPayment: string | null = null;
  get cashChange(): number | null { return changeDue(this.receivedAmount, this.paymentAmount); }
  private updateSummary(): void {
    this.today = this.localDate();
    this.familyCoverage = coverage(this.installments, this.today);
    this.totalDebt = debt(this.installments);
    this.lastPayment = latestPaymentDate(this.installments);
  }

  @HostListener('window:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' || event.key === '/' && !typing && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (this.createDialog?.nativeElement.open || this.completionDialog?.nativeElement.open) return;
      event.preventDefault();
      this.searchInput?.nativeElement.focus();
      this.searchInput?.nativeElement.select();
    } else if (event.altKey && !event.ctrlKey && !event.metaKey && /^[1-4]$/.test(event.key) && this.selectedInstallment && this.canWrite && !this.paying && !this.createDialog?.nativeElement.open && !this.completionDialog?.nativeElement.open) {
      event.preventDefault();
      this.paymentMethod = METHODS[Number(event.key) - 1].value;
      this.paymentError = '';
      this.cdr.markForCheck();
    }
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.queryParamMap.get('familyId'));
    this.requestedFamilyId = Number.isSafeInteger(id) && id > 0 ? id : null;
    this.loadCatalog();
  }
  ngOnDestroy(): void {
    this.catalogRequest?.unsubscribe();
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.createRequest?.unsubscribe();
    this.paymentRequest?.unsubscribe();
  }
  closeSearch(): void { setTimeout(() => { this.searchFocused = false; this.cdr.markForCheck(); }, 100); }
  chooseFirst(event: Event): void {
    event.preventDefault();
    if (this.matchingFamilies.length) this.selectFamily(this.matchingFamilies[0].id);
  }
  loadCatalog(): void {
    this.catalogRequest?.unsubscribe();
    this.loadingCatalog = true;
    this.pageError = '';
    this.catalogRequest = forkJoin({ families: this.api.get<Family[]>('/families'), plans: this.api.get<Plan[]>('/plans') }).subscribe({
      next: ({ families, plans }) => {
        this.families = families;
        this.familySearchIndex = families.map(family => ({
          family,
          text: family.members.map(member => member.name).join(' ').toLocaleLowerCase('es-AR').normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
          dnis: family.members.map(member => member.dni.replace(/\D/g, '')),
        }));
        this.plans = plans;
        this.updateSearch(this.familyQuery);
        this.loadingCatalog = false;
        if (this.requestedFamilyId !== null) {
          const id = this.requestedFamilyId;
          this.requestedFamilyId = null;
          if (families.some(family => family.id === id)) this.selectFamily(id);
          else this.pageError = `No se encontró el grupo #${id}. Buscá otra familia.`;
        }
        if (this.selectedFamilyId && !families.some(family => family.id === this.selectedFamilyId)) this.nextClient();
        this.cdr.markForCheck();
      },
      error: error => { this.pageError = apiError(error); this.loadingCatalog = false; this.cdr.markForCheck(); },
    });
  }
  selectFamily(id: number): void {
    if (this.paying || !this.families.some(family => family.id === id)) return;
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.createRequest?.unsubscribe();
    this.selectedFamilyId = id;
    this.updateSearch('');
    this.searchFocused = false;
    this.searchInput?.nativeElement.blur();
    this.selectedInstallment = null;
    this.installments = [];
    this.updateSummary();
    this.detailError = this.listError = this.paymentError = this.createError = '';
    this.loadInstallments(id);
  }
  loadInstallments(familyId: number, detailId?: number): void {
    if (familyId !== this.selectedFamilyId || this.paying) return;
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.loadingList = true;
    this.loadingDetail = false;
    this.listError = '';
    this.listRequest = this.api.get<Installment[]>(`/installments?familyId=${encodeURIComponent(familyId)}`).subscribe({
      next: installments => {
        this.installments = installments;
        this.updateSummary();
        this.loadingList = false;
        const chosen = installments.find(item => item.id === detailId) || installments.find(item => item.id === this.selectedInstallment?.id) || oldestOutstanding(installments) ||
          installments.reduce<Installment | undefined>((latest, item) => !latest || item.dueDate > latest.dueDate ? item : latest, undefined);
        if (chosen) this.selectInstallment(chosen.id);
        else this.selectedInstallment = null;
        this.cdr.markForCheck();
      },
      error: error => { this.listError = apiError(error); this.loadingList = false; this.cdr.markForCheck(); },
    });
  }
  selectInstallment(id: number): void {
    if (this.paying || !this.installments.some(item => item.id === id)) return;
    this.detailRequest?.unsubscribe();
    this.selectedInstallment = null;
    this.loadingDetail = true;
    this.detailError = this.paymentError = '';
    this.detailRequest = this.api.get<Installment>(`/installments/${id}`).subscribe({
      next: installment => {
        this.selectedInstallment = installment;
        this.installments = this.installments.map(item => item.id === id ? installment : item);
        this.updateSummary();
        this.loadingDetail = false;
        this.paymentAmount = balance(installment) || null;
        this.receivedAmount = null;
        this.paymentReference = '';
        this.paymentMethod = 'EFECTIVO';
        this.today = this.localDate();
        this.paymentDate = this.today;
        this.showPaymentDate = false;
        this.cdr.markForCheck();
      },
      error: error => { this.detailError = apiError(error); this.loadingDetail = false; this.cdr.markForCheck(); },
    });
  }
  openCreate(): void { this.createError = ''; this.createDialog?.nativeElement.showModal(); }
  closeCreate(): void { if (!this.creating && this.createDialog?.nativeElement.open) this.createDialog.nativeElement.close(); }
  onCreateClose(): void { if (!this.creating) this.createError = ''; }
  onCreateCancel(event: Event): void { if (this.creating) event.preventDefault(); }
  createInstallment(): void {
    if (!this.canWrite || this.creating || !this.selectedFamilyId) return;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.newPeriod)) { this.createError = 'Elegí un período válido.'; return; }
    const familyId = this.selectedFamilyId;
    this.createError = '';
    this.creating = true;
    this.createRequest = this.api.post<Installment>('/installments', { familyId, period: this.newPeriod }).subscribe({
      next: installment => { this.creating = false; this.closeCreate(); this.loadInstallments(familyId, installment.id); this.cdr.markForCheck(); },
      error: error => { this.createError = apiError(error); this.creating = false; this.cdr.markForCheck(); },
    });
  }
  addPayment(): void {
    const installment = this.selectedInstallment;
    if (!this.canWrite || this.paying || !installment || balance(installment) <= 0) return;
    const amount = this.paymentAmount;
    if (!validMoney(amount) || amount <= 0 || amount > balance(installment)) {
      this.paymentError = 'El importe debe ser mayor a cero, con hasta dos decimales, y no superar el saldo de esta cuota.';
      return;
    }
    if (!validPaymentDate(this.paymentDate, installment.period)) {
      this.paymentError = 'La fecha debe ser válida y no anterior al primer día del período. Usá “Cambiar fecha de pago” para corregirla.';
      return;
    }
    if (this.paymentMethod !== 'EFECTIVO' && !this.paymentReference.trim()) {
      this.paymentError = 'Ingresá la referencia o el número de comprobante del medio de pago.';
      return;
    }
    if (this.paymentMethod === 'EFECTIVO' && (!validMoney(this.receivedAmount) || this.receivedAmount < amount)) {
      this.paymentError = 'Ingresá el efectivo recibido, con hasta dos decimales, igual o mayor al importe del pago.';
      return;
    }
    const family = this.selectedFamily;
    if (!family) return;
    const change = this.paymentMethod === 'EFECTIVO' ? changeDue(this.receivedAmount, amount) : null;
    const previousIds = new Set(installment.payments.map(payment => payment.id));
    const reference = this.paymentReference.trim() || `CAJA-${Date.now()}-${crypto.randomUUID()}`;
    this.paymentError = '';
    this.paying = true;
    this.paymentRequest = this.api.post<Installment>(`/installments/${installment.id}/payments`, {
      amount, paymentDate: this.paymentDate, reference, method: this.paymentMethod,
    }).subscribe({
      next: updated => {
        this.paying = false;
        this.selectedInstallment = updated;
        this.installments = this.installments.map(item => item.id === updated.id ? updated : item);
        this.updateSummary();
        const payment = updated.payments.reduce<Payment | undefined>((latest, item) =>
          !previousIds.has(item.id) && (!latest || item.id > latest.id) ? item : latest, undefined);
        if (payment) {
          this.completedPayment = { payment, installment: updated, family, change };
          this.completionDialog?.nativeElement.showModal();
        } else {
          this.paymentError = 'El pago se registró, pero el servidor no devolvió la constancia. Actualizá la cuota para consultar el historial.';
        }
        this.paymentAmount = balance(updated) || null;
        this.receivedAmount = null;
        this.paymentReference = '';
        this.cdr.markForCheck();
      },
      error: error => { this.paymentError = apiError(error); this.paying = false; this.cdr.markForCheck(); },
    });
  }
  nextClient(): void {
    if (this.paying) return;
    if (this.completionDialog?.nativeElement.open) this.completionDialog.nativeElement.close();
    this.completedPayment = null;
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.selectedFamilyId = null;
    this.selectedInstallment = null;
    this.installments = [];
    this.updateSearch('');
    this.updateSummary();
    this.paymentError = this.printError = '';
    this.loadingList = this.loadingDetail = false;
    this.cdr.markForCheck();
    setTimeout(() => this.searchInput?.nativeElement.focus());
  }
  familyName(family: Family): string { return family.members.find(member => member.relationship === 'TITULAR')?.name || `Familia ${family.id}`; }
  planName(id: number): string { return this.plans.find(plan => plan.id === id)?.name || `Plan #${id}`; }
  isOverdue(item: Installment): boolean { return balance(item) > 0 && item.dueDate < this.today; }
  statusName(item: Installment): string {
    if (this.isOverdue(item)) return item.status === 'PARCIAL' ? 'Pago parcial · vencida' : 'Vencida';
    return item.status === 'PAGADA' ? 'Pagada' : item.status === 'PARCIAL' ? 'Pago parcial' : 'Pendiente';
  }
  methodName(method: PaymentMethod | null): string { return METHODS.find(item => item.value === method)?.label || 'No registrado'; }
  periodName(period: string): string {
    let label = this.periodLabels.get(period);
    if (!label) {
      const [year, month] = period.split('-').map(Number);
      label = PERIOD_FORMAT.format(new Date(year, month - 1, 1));
      this.periodLabels.set(period, label);
    }
    return label;
  }
  printReceipt(payment: Payment, installment: Installment, family = this.selectedFamily): void {
    this.printError = '';
    if (!family) return;
    const popup = window.open('', '_blank', 'width=560,height=720');
    if (!popup) { this.printError = 'El navegador bloqueó la ventana de impresión. Permití ventanas emergentes e intentá nuevamente.'; return; }
    const doc = popup.document;
    doc.title = `Constancia de pago #${payment.id}`;
    const style = doc.createElement('style');
    style.textContent = `@page { size: ${this.api.receiptFormat === 'a4' ? 'A4' : '80mm 297mm'}; margin: ${this.api.receiptFormat === 'a4' ? '18mm' : '3mm'}; }
      body { font: 13px Arial, sans-serif; color: #192524; margin: ${this.api.receiptFormat === 'a4' ? '20mm auto' : '0 auto'}; max-width: ${this.api.receiptFormat === 'a4' ? '165mm' : '74mm'}; }
      h1 { font-size: 18px; margin-bottom: 4px; } p { margin: 5px 0; } .row { display:flex; justify-content:space-between; gap:12px; padding:7px 0; border-bottom:1px solid #ddd; }
      .row strong { text-align:right; overflow-wrap:anywhere; } .note { margin-top:22px; border-top:1px solid #aaa; padding-top:10px; font-size:11px; }
      @media screen { body { padding:24px; } }`;
    doc.head.append(style);
    const heading = doc.createElement('h1');
    heading.textContent = 'La Cochería';
    doc.body.append(heading);
    const subtitle = doc.createElement('p');
    subtitle.textContent = 'Constancia interna de pago · No es factura fiscal';
    doc.body.append(subtitle);
    const rows: [string, string][] = [
      ['Pago #', String(payment.id)], ['Familia', this.familyName(family)], ['Grupo #', String(family.id)],
      ['Cuota', `${this.periodName(installment.period)} · #${installment.id}`], ['Fecha', payment.paymentDate.split('-').reverse().join('/')],
      ['Medio', this.methodName(payment.method)], ['Referencia', payment.reference], ['Importe abonado', MONEY_FORMAT.format(payment.amount)],
    ];
    for (const [label, value] of rows) {
      const row = doc.createElement('div'); row.className = 'row';
      const name = doc.createElement('span'); name.textContent = label;
      const content = doc.createElement('strong'); content.textContent = value;
      row.append(name, content); doc.body.append(row);
    }
    const note = doc.createElement('p'); note.className = 'note';
    note.textContent = 'Constancia de un pago registrado sobre una cuota. Los importes de otras cuotas no están incluidos.';
    doc.body.append(note);
    popup.focus();
    popup.setTimeout(() => popup.print(), 250);
  }
  private localDate(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
}
