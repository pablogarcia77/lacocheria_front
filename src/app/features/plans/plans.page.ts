import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Benefit, BenefitType, FuneralService, Plan, PlanDetails, Tariff, TariffInput } from '../../core/models';

interface PlanDraft {
  name: string;
  minAge: number | null;
  maxAge: number | null;
  funeralService: FuneralService;
  funeralDetails: string;
  benefits: Benefit[];
}

interface TariffDraft {
  effectiveFrom: string;
  monthlyFee: number | null;
  adherentFee: number | null;
}

const BENEFIT_TYPES: BenefitType[] = ['MEDICO', 'FARMACIA', 'ENFERMERIA'];
const BENEFIT_LABELS: Record<BenefitType, string> = {
  MEDICO: 'Atención médica', FARMACIA: 'Farmacia', ENFERMERIA: 'Enfermería',
};
const CURRENCY = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const DATE = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'long', year: 'numeric' });

@Component({
  selector: 'app-plans-page',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './plans.page.html',
  styleUrl: './plans.page.css',
})
export class PlansPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly plans = signal<Plan[]>([]);
  readonly selected = signal<Plan | null>(null);
  readonly history = signal<Tariff[]>([]);
  readonly loading = signal(true);
  readonly loadingDetail = signal(false);
  readonly loadingHistory = signal(false);
  readonly saving = signal(false);
  readonly savingTariff = signal(false);
  readonly archiving = signal(false);
  readonly listError = signal('');
  readonly detailError = signal('');
  readonly historyError = signal('');
  readonly formError = signal('');
  readonly tariffError = signal('');
  readonly notice = signal('');
  readonly benefitTypes = BENEFIT_TYPES;
  readonly editing = signal(false);
  readonly creating = signal(false);
  readonly addingTariff = signal(false);
  draft: PlanDraft = this.newDraft();
  initialTariff: TariffDraft = this.newTariff();
  nextTariff: TariffDraft = this.newTariff();
  lookupId: number | null = null;
  private detailRequest = 0;
  private historyRequest = 0;

  ngOnInit(): void { this.loadPlans(true); }

  get canManage(): boolean { return this.auth.can(['ADMINISTRADOR']); }

  get busy(): boolean { return this.saving() || this.savingTariff() || this.archiving(); }

  loadPlans(selectFirst = false): void {
    this.loading.set(true);
    this.listError.set('');
    this.api.get<Plan[]>('/plans').subscribe({
      next: plans => {
        this.plans.set(plans);
        this.loading.set(false);
        if (selectFirst && plans.length && !this.selected() && !this.creating() && !this.loadingDetail()) this.open(plans[0].id);
      },
      error: error => { this.listError.set(apiError(error)); this.loading.set(false); },
    });
  }

  open(id: number): void {
    if (this.busy) return;
    const request = ++this.detailRequest;
    ++this.historyRequest;
    this.selected.set(null);
    this.history.set([]);
    this.editing.set(false);
    this.creating.set(false);
    this.addingTariff.set(false);
    this.loadingDetail.set(true);
    this.detailError.set('');
    this.historyError.set('');
    this.formError.set('');
    this.tariffError.set('');
    this.notice.set('');
    this.api.get<Plan>(`/plans/${id}`).subscribe({
      next: plan => {
        if (request !== this.detailRequest) return;
        this.selected.set(plan);
        this.loadingDetail.set(false);
        this.loadHistory(plan);
      },
      error: error => {
        if (request !== this.detailRequest) return;
        this.detailError.set(apiError(error));
        this.loadingDetail.set(false);
      },
    });
  }

  findById(): void {
    if (this.lookupId != null && Number.isSafeInteger(this.lookupId) && this.lookupId > 0) {
      this.open(this.lookupId);
    } else {
      this.detailError.set('Ingresá un ID de plan válido.');
    }
  }

  startCreate(): void {
    if (!this.canManage || this.busy) return;
    ++this.detailRequest;
    this.selected.set(null);
    this.history.set([]);
    this.loadingDetail.set(false);
    this.creating.set(true);
    this.editing.set(false);
    this.addingTariff.set(false);
    this.draft = this.newDraft();
    this.initialTariff = this.newTariff();
    this.clearMessages();
  }

  startEdit(): void {
    const plan = this.selected();
    if (!this.canManage || !plan?.active || this.busy) return;
    this.draft = {
      name: plan.name,
      minAge: plan.minAge,
      maxAge: plan.maxAge,
      funeralService: plan.funeralService,
      funeralDetails: plan.funeralDetails,
      benefits: plan.benefits.map(benefit => ({ ...benefit })),
    };
    this.formError.set('');
    this.notice.set('');
    this.editing.set(true);
    this.addingTariff.set(false);
  }

  cancelForm(): void {
    if (this.busy) return;
    this.editing.set(false);
    this.creating.set(false);
    this.formError.set('');
    if (!this.selected() && this.plans().length) this.open(this.plans()[0].id);
  }

  addBenefit(): void {
    this.draft.benefits.push({ type: 'MEDICO', description: '', discountPercent: null });
  }

  removeBenefit(index: number): void { this.draft.benefits.splice(index, 1); }

  savePlan(): void {
    const plan = this.selected();
    if (!this.canManage || this.busy || (!this.creating() && (!plan?.active || !this.editing()))) return;
    const details = this.validDetails();
    if (!details) return;
    let payload: PlanDetails | (PlanDetails & { tariff: TariffInput }) = details;
    if (this.creating()) {
      const tariff = this.validTariff(this.initialTariff, [], 'form');
      if (!tariff) return;
      payload = { ...details, tariff };
    }
    this.saving.set(true);
    this.formError.set('');
    const request = this.creating()
      ? this.api.post<Plan>('/plans', payload)
      : this.api.put<Plan>(`/plans/${plan!.id}`, payload);
    request.subscribe({
      next: result => {
        this.saving.set(false);
        this.creating.set(false);
        this.editing.set(false);
        this.notice.set(plan ? 'Los cambios del plan se guardaron.' : 'El plan se creó correctamente.');
        this.selected.set(result);
        this.history.set([...result.tariffs].reverse());
        this.loadHistory(result);
        this.loadPlans();
      },
      error: error => { this.formError.set(apiError(error)); this.saving.set(false); },
    });
  }

  startTariff(): void {
    const plan = this.selected();
    if (!this.canManage || !plan?.active || this.busy) return;
    const latest = plan.tariffs.reduce<string | null>(
      (date, tariff) => !date || tariff.effectiveFrom > date ? tariff.effectiveFrom : date, null);
    const currentMonth = this.firstOfMonth();
    const suggested = latest ? this.addMonths(latest, 6) : currentMonth;
    this.nextTariff = { effectiveFrom: suggested > currentMonth ? suggested : currentMonth, monthlyFee: null, adherentFee: null };
    this.tariffError.set('');
    this.notice.set('');
    this.addingTariff.set(true);
    this.editing.set(false);
  }

  saveTariff(): void {
    const plan = this.selected();
    if (!this.canManage || !plan?.active || !this.addingTariff() || this.busy) return;
    const payload = this.validTariff(this.nextTariff, plan.tariffs, 'tariff');
    if (!payload) return;
    this.savingTariff.set(true);
    this.tariffError.set('');
    this.api.post<Tariff>(`/plans/${plan.id}/tariffs`, payload).subscribe({
      next: tariff => {
        this.savingTariff.set(false);
        this.addingTariff.set(false);
        this.selected.set({ ...plan, tariffs: [...plan.tariffs, tariff] });
        ++this.historyRequest;
        this.history.set([...plan.tariffs, tariff].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)));
        this.notice.set('La tarifa se registró. Las cuotas abiertas se actualizaron según su vigencia.');
        this.refreshSelected(plan.id);
      },
      error: error => { this.tariffError.set(apiError(error)); this.savingTariff.set(false); },
    });
  }

  archive(): void {
    const plan = this.selected();
    if (!this.canManage || !plan?.active || this.busy) return;
    if (!window.confirm(`¿Archivar el plan «${plan.name}»? Dejará de aparecer en el listado de planes activos.`)) return;
    this.archiving.set(true);
    this.detailError.set('');
    this.api.delete(`/plans/${plan.id}`).subscribe({
      next: () => {
        this.archiving.set(false);
        this.selected.set({ ...plan, active: false });
        this.editing.set(false);
        this.addingTariff.set(false);
        this.notice.set('El plan fue archivado. Podés seguir consultándolo por ID.');
        this.loadPlans();
      },
      error: error => { this.detailError.set(apiError(error)); this.archiving.set(false); },
    });
  }

  currentTariff(plan: Plan): Tariff | null {
    const today = this.localToday();
    return plan.tariffs.reduce<Tariff | null>((latest, tariff) =>
      tariff.effectiveFrom <= today && (!latest || tariff.effectiveFrom > latest.effectiveFrom) ? tariff : latest, null);
  }

  benefitLabel(type: BenefitType): string {
    return BENEFIT_LABELS[type];
  }

  serviceLabel(type: FuneralService): string {
    return type === 'PARCELA' ? 'Parcela' : 'Cremación';
  }

  money(amount: number): string { return CURRENCY.format(amount); }

  date(value: string): string { return DATE.format(new Date(`${value}T12:00:00`)); }

  private loadHistory(plan: Plan): void {
    const request = ++this.historyRequest;
    this.history.set([...plan.tariffs].reverse());
    this.loadingHistory.set(true);
    this.historyError.set('');
    this.api.get<Tariff[]>(`/plans/${plan.id}/tariffs`).subscribe({
      next: tariffs => {
        if (request !== this.historyRequest || this.selected()?.id !== plan.id) return;
        this.history.set([...tariffs].reverse());
        this.loadingHistory.set(false);
      },
      error: error => {
        if (request !== this.historyRequest || this.selected()?.id !== plan.id) return;
        this.historyError.set(apiError(error));
        this.loadingHistory.set(false);
      },
    });
  }

  private refreshSelected(id: number): void {
    this.api.get<Plan>(`/plans/${id}`).subscribe({
      next: plan => {
        if (this.selected()?.id !== id) return;
        this.selected.set(plan);
        this.loadHistory(plan);
        this.loadPlans();
      },
      error: error => { if (this.selected()?.id === id) this.detailError.set(apiError(error)); },
    });
  }

  private validDetails(): PlanDetails | null {
    const { name, minAge, maxAge, funeralService, funeralDetails, benefits } = this.draft;
    if (!name.trim() || !funeralDetails.trim()) {
      this.formError.set('Completá el nombre y el detalle del servicio funerario.');
      return null;
    }
    if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge == null || maxAge == null || minAge < 0 || maxAge < minAge) {
      this.formError.set('Ingresá edades válidas: la mínima debe ser igual o menor que la máxima.');
      return null;
    }
    if (benefits.some(benefit => !benefit.description.trim() ||
        (benefit.discountPercent != null && (!Number.isFinite(benefit.discountPercent) || benefit.discountPercent < 0 || benefit.discountPercent > 100)))) {
      this.formError.set('Cada beneficio necesita descripción; el descuento debe estar entre 0 y 100 %.');
      return null;
    }
    this.formError.set('');
    return {
      name: name.trim(), minAge, maxAge, funeralService, funeralDetails: funeralDetails.trim(),
      benefits: benefits.map(benefit => ({ ...benefit, description: benefit.description.trim(), discountPercent: benefit.discountPercent ?? null })),
    };
  }

  private validTariff(draft: TariffDraft, existing: Tariff[], destination: 'form' | 'tariff'): TariffInput | null {
    const fail = (message: string): null => {
      (destination === 'form' ? this.formError : this.tariffError).set(message);
      return null;
    };
    if (!/^\d{4}-\d{2}-01$/.test(draft.effectiveFrom) ||
        Number.isNaN(Date.parse(`${draft.effectiveFrom}T12:00:00`))) {
      return fail('La vigencia debe comenzar el primer día de un mes.');
    }
    if (draft.monthlyFee == null || draft.adherentFee == null ||
        !Number.isFinite(draft.monthlyFee) || !Number.isFinite(draft.adherentFee) ||
        draft.monthlyFee < 0 || draft.adherentFee < 0) {
      return fail('Ingresá importes válidos, iguales o mayores que cero.');
    }
    const month = this.monthNumber(draft.effectiveFrom);
    if (existing.some(tariff => Math.abs(month - this.monthNumber(tariff.effectiveFrom)) < 6)) {
      return fail('Las vigencias de un plan deben tener al menos seis meses de separación.');
    }
    (destination === 'form' ? this.formError : this.tariffError).set('');
    return { effectiveFrom: draft.effectiveFrom, monthlyFee: draft.monthlyFee, adherentFee: draft.adherentFee };
  }

  private newDraft(): PlanDraft {
    return { name: '', minAge: 0, maxAge: 100, funeralService: 'PARCELA', funeralDetails: '', benefits: [] };
  }

  private newTariff(): TariffDraft {
    return { effectiveFrom: this.firstOfMonth(), monthlyFee: null, adherentFee: null };
  }

  private localToday(): string {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  private firstOfMonth(): string { return `${this.localToday().slice(0, 7)}-01`; }

  private monthNumber(value: string): number {
    return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
  }

  private addMonths(value: string, months: number): string {
    const date = new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1 + months, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
  }

  private clearMessages(): void {
    this.detailError.set('');
    this.historyError.set('');
    this.formError.set('');
    this.tariffError.set('');
    this.notice.set('');
  }
}
