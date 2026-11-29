/**
 * Vínculo do escritório a um plano do catálogo (spec 2026-11-29 vínculo escritório-plano, VP-RN-xx).
 * Contrato de `/platform/firms/{id}/plan/**`. Valores e memória de cálculo chegam prontos do backend.
 */
import { PlanCycle, PlanLimitsDTO, PlanPriceStatus, PlanPricingModel } from './plan-catalog.model';

export type PlanAssignmentKind = 'INITIAL' | 'PLAN_CHANGE' | 'VERSION_MIGRATION' | 'TIER_CHANGE' | 'CYCLE_CHANGE';
export type PlanAssignmentDirection = 'UP' | 'DOWN' | 'LATERAL';
export type PlanAssignmentEndReason = 'REPLACED' | 'ENDED' | 'CONVERTED_TO_TRIAL' | 'CANCELED';

export interface TierRangeDTO {
  from: number;
  to: number | null;
}

export interface PlanAssignmentDTO {
  id: string | null;
  planId: string;
  planCode: string;
  /** Nome na hora do vínculo (snapshot). */
  planName: string;
  currentPlanName: string | null;
  versionId: string;
  versionNumber: number;
  priceStatus: PlanPriceStatus;
  pricingModel: PlanPricingModel;
  cycle: PlanCycle;
  startsOn: string;
  endsOn: string | null;
  recordedAt: string | null;
  endedAt: string | null;
  endReason: PlanAssignmentEndReason | null;
  kind: PlanAssignmentKind;
  direction: PlanAssignmentDirection | null;
  tier: TierRangeDTO | null;
  tierChosen: boolean;
  calculatedTier: TierRangeDTO | null;
  monthlyAmount: number;
  annualGross: number | null;
  annualDiscountPercent: number | null;
  cycleAmount: number;
  limits: PlanLimitsDTO;
  modules: { code: string; label: string }[];
  companiesCounted: number;
  usersCounted: number;
  overLimitAtAssignment: boolean;
  /** Uma linha por passo do cálculo, em pt. */
  memory: string[];
  note: string | null;
  reason: string | null;
  contactRequestId: string | null;
  createdBy: string | null;
}

export interface FirmPlanDTO {
  current: PlanAssignmentDTO | null;
  usage: { companiesInUse: number; usersInUse: number };
  overLimit: { companies: boolean; users: boolean };
  tierMismatch: { from: number; to: number | null; monthlyAmount: number | null } | null;
  assignable: boolean;
  /** Code de `PLAN_ASSIGNMENT_ERRORS` (status ou isento). */
  notAssignableReason: string | null;
  limitsEnforced: boolean;
}

/** Cada linha de `GET /platform/firms`: vínculo atual resumido. */
export interface FirmPlanRowDTO {
  planName: string;
  versionNumber: number;
  cycle: PlanCycle;
  overLimit: boolean;
}

export interface PlanAssignmentRequestDTO {
  planId: string;
  planVersionId: string;
  cycle: PlanCycle;
  tierFromCompanies?: number | null;
  /** aaaa-mm-dd. */
  startsOn: string;
  note?: string | null;
  reason?: string | null;
  contactRequestId?: string | null;
  expectedCurrentAssignmentId?: string | null;
  acknowledgeOverLimit?: boolean;
}

export interface PlanOverLimitDTO {
  companiesInUse: number;
  maxCompanies: number | null;
  usersInUse: number;
  maxUsers: number | null;
}

export interface PlanQuoteResponseDTO {
  quote: PlanAssignmentDTO;
  warnings: { overLimit: PlanOverLimitDTO | null; versionChanged: boolean };
}

export interface PlanChangeDTO {
  current: PlanAssignmentDTO;
  previous: PlanAssignmentDTO | null;
}

export interface PlanEndRequestDTO {
  reason: string;
  expectedCurrentAssignmentId: string | null;
}

/** O que a tela leva do pedido de contratação para o formulário. */
export interface PlanPrefill {
  planId?: string | null;
  /** Versão e valor do pedido, para avisar quando a vigente é outra. */
  planVersionId?: string | null;
  planVersionNumber?: number | null;
  quotedAmount?: number | null;
  cycle?: PlanCycle | null;
  contactRequestId?: string | null;
}

/** Codes de erro da feature (a tela trata inline). */
export const PLAN_ASSIGNMENT_ERRORS = {
  status: 'error.platform.plan.assignment.status',
  exempt: 'error.platform.plan.assignment.exempt',
  planUnavailable: 'error.platform.plan.assignment.plan.unavailable',
  versionChanged: 'error.platform.plan.assignment.version.changed',
  priceMissing: 'error.platform.plan.assignment.price.missing',
  cycleUnavailable: 'error.platform.plan.assignment.cycle.unavailable',
  tierInvalid: 'error.platform.plan.assignment.tier.invalid',
  tierBelowUsage: 'error.platform.plan.assignment.tier.below.usage',
  startInvalid: 'error.platform.plan.assignment.start.invalid',
  overLimit: 'error.platform.plan.assignment.over.limit',
  unchanged: 'error.platform.plan.assignment.unchanged',
  stale: 'error.platform.plan.assignment.stale',
  none: 'error.platform.plan.assignment.none',
  requestInvalid: 'error.platform.plan.assignment.request.invalid',
  reasonRequired: 'error.platform.reason.required',
  busy: 'error.plan.limit.busy',
} as const;

/** Textos de reserva por code (a `message` da API vence quando vier). */
export const PLAN_ASSIGNMENT_FALLBACKS: Record<string, string> = {
  [PLAN_ASSIGNMENT_ERRORS.status]: 'Só dá para vincular plano a escritório ativo. Libere ou reative o escritório antes.',
  [PLAN_ASSIGNMENT_ERRORS.exempt]: 'O escritório da CS Hub não tem plano.',
  [PLAN_ASSIGNMENT_ERRORS.planUnavailable]: 'Este plano não está disponível para este escritório.',
  [PLAN_ASSIGNMENT_ERRORS.versionChanged]: 'Uma versão nova deste plano foi publicada. Confira o valor de novo.',
  [PLAN_ASSIGNMENT_ERRORS.priceMissing]: 'Esta versão está com preço a definir. Publique uma versão com preço antes de vincular.',
  [PLAN_ASSIGNMENT_ERRORS.cycleUnavailable]: 'Esta versão não tem ciclo anual.',
  [PLAN_ASSIGNMENT_ERRORS.tierInvalid]: 'Faixa inválida para esta versão.',
  [PLAN_ASSIGNMENT_ERRORS.tierBelowUsage]: 'A faixa escolhida é menor que o uso do escritório.',
  [PLAN_ASSIGNMENT_ERRORS.startInvalid]: 'Informe um início dentro do prazo permitido.',
  [PLAN_ASSIGNMENT_ERRORS.overLimit]: 'O escritório passa do limite deste plano. Confirme para vincular mesmo assim.',
  [PLAN_ASSIGNMENT_ERRORS.unchanged]: 'O escritório já está neste plano, versão, faixa e ciclo.',
  [PLAN_ASSIGNMENT_ERRORS.stale]: 'O plano deste escritório mudou enquanto você editava. Recarregue.',
  [PLAN_ASSIGNMENT_ERRORS.none]: 'O escritório não tem plano vinculado.',
  [PLAN_ASSIGNMENT_ERRORS.requestInvalid]: 'Pedido de contratação não encontrado para este escritório.',
  [PLAN_ASSIGNMENT_ERRORS.reasonRequired]: 'Informe o motivo: ele fica gravado no histórico do escritório.',
  [PLAN_ASSIGNMENT_ERRORS.busy]: 'Outra gravação do escritório está em andamento. Tente de novo em instantes.',
};

export const PLAN_KIND_LABELS: Record<PlanAssignmentKind, string> = {
  INITIAL: 'Vínculo inicial',
  PLAN_CHANGE: 'Troca de plano',
  VERSION_MIGRATION: 'Migração de versão',
  TIER_CHANGE: 'Troca de faixa',
  CYCLE_CHANGE: 'Troca de ciclo',
};

export const PLAN_DIRECTION_LABELS: Record<PlanAssignmentDirection, string> = {
  UP: 'valor sobe',
  DOWN: 'valor desce',
  LATERAL: 'mesmo valor mensal',
};

export const PLAN_END_REASON_LABELS: Record<PlanAssignmentEndReason, string> = {
  REPLACED: 'Substituído por outro vínculo',
  ENDED: 'Encerrado pela plataforma',
  CONVERTED_TO_TRIAL: 'Convertido em teste',
  CANCELED: 'Escritório cancelado',
};
