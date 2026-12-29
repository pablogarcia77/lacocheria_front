export type Role = 'ADMINISTRADOR' | 'CONTADOR' | 'VENDEDOR' | 'COBRADOR';
export type Relationship = 'TITULAR' | 'CONYUGE' | 'HIJO' | 'ADHERENTE';
export type BenefitType = 'MEDICO' | 'FARMACIA' | 'ENFERMERIA';
export type FuneralService = 'PARCELA' | 'CREMACION';
export type InstallmentStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADA';

export interface AuthResponse { token: string; tokenType: string; expiresIn: number; role: Role; username: string; }
export interface UserAccount { id: number; username: string; role: Role; active: boolean; }
export interface UserInput { username: string; password?: string; role: Role; }
export interface Benefit { type: BenefitType; description: string; discountPercent: number | null; }
export interface Tariff { id: number; effectiveFrom: string; monthlyFee: number; adherentFee: number; updatedAt: string; }
export interface TariffInput { effectiveFrom: string; monthlyFee: number; adherentFee: number; }
export interface PlanDetails { name: string; minAge: number; maxAge: number; funeralDetails: string; benefits: Benefit[]; }
export interface Plan extends PlanDetails { id: number; active: boolean; tariffs: Tariff[]; }
export interface Member { dni: string; name: string; phone: string; address: string; birthDate: string; relationship: Relationship; relationshipDescription: string | null; }
export interface Family { id: number; planId: number; funeralService: FuneralService | null; members: Member[]; }
export interface FamilyInput { planId: number; funeralService: FuneralService; members: Member[]; }
export interface LegacyCertificateSummary { number: string; holder: string; planCode: string; status: string; }
export interface LegacyCertificateMember {
  sequence: string;
  name: string;
  documentNumber: string | null;
  birthDate: string | null;
  relationshipCode: string;
  status: string;
}
export interface LegacyCertificate {
  summary: LegacyCertificateSummary;
  address: string;
  phone: string;
  joinedOn: string | null;
  members: LegacyCertificateMember[];
}
export type PaymentMethod = 'EFECTIVO' | 'TRANSFERENCIA' | 'DEBITO' | 'CREDITO';
export interface Payment { id: number; amount: number; paymentDate: string; reference: string; method: PaymentMethod | null; }
export interface AmountChange { id: number; oldAmount: number; newAmount: number; changedAt: string; tariffId: number; }
export interface Installment { id: number; familyId: number; period: string; dueDate: string; amount: number; paidAmount: number; status: InstallmentStatus; payments: Payment[]; amountChanges: AmountChange[]; }
