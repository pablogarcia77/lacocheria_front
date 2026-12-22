import { Installment } from '../../core/models';

export interface FamilyCoverage { label: string; tone: 'good' | 'warning' | 'late' | 'neutral'; }

const cents = (amount: number): number => Math.round(amount * 100);

export function balance(item: Installment): number {
  return Math.max(0, cents(item.amount) - cents(item.paidAmount)) / 100;
}

export function debt(installments: readonly Installment[]): number {
  let total = 0;
  for (const item of installments) total += cents(balance(item));
  return total / 100;
}

export function changeDue(received: number | null, amount: number | null): number | null {
  if (!validMoney(received) || !validMoney(amount)) return null;
  return (cents(received) - cents(amount)) / 100;
}

export function oldestOutstanding(installments: readonly Installment[]): Installment | undefined {
  let oldest: Installment | undefined;
  for (const item of installments) {
    if (balance(item) > 0 && (!oldest || item.dueDate < oldest.dueDate ||
      (item.dueDate === oldest.dueDate && item.id < oldest.id))) oldest = item;
  }
  return oldest;
}

export function coverage(installments: readonly Installment[], today: string): FamilyCoverage {
  if (!installments.length) return { label: 'Sin cuotas registradas', tone: 'neutral' };
  let outstanding = 0;
  let partial = false;
  const overduePeriods = new Set<string>();
  for (const item of installments) {
    if (balance(item) > 0) {
      outstanding++;
      if (item.paidAmount > 0) partial = true;
      if (item.dueDate < today) overduePeriods.add(item.period);
    }
  }
  if (overduePeriods.size) return { label: `En mora ${overduePeriods.size} ${overduePeriods.size === 1 ? 'mes' : 'meses'}`, tone: 'late' };
  if (outstanding) return { label: partial ? 'Pago parcial / Por vencer' : 'Por vencer', tone: 'warning' };
  return { label: 'Al día según cuotas registradas', tone: 'good' };
}

export function latestPaymentDate(installments: readonly Installment[]): string | null {
  let latest: string | null = null;
  for (const item of installments) for (const payment of item.payments) {
    if (latest === null || payment.paymentDate > latest) latest = payment.paymentDate;
  }
  return latest;
}

export function validPaymentDate(date: string, period: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < `${period}-01`) return false;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day;
}

export function validMoney(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7;
}
