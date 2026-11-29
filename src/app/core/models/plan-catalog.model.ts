/**
 * Catálogo de planos do Taxify (spec 2026-11-29 contratação e cobrança, entrega 1: vitrine, sem gateway).
 * Contrato de `/platform/plans`, `/billing-taxify` e `/platform/billing/contact-requests`. Valores em BRL chegam
 * prontos do backend (cotação e memória de cálculo); a tela só formata.
 */
import { FirmAccessStatus, FirmBlockedReason } from './firm-access.model';

export type PlanVisibility = 'PUBLIC' | 'PRIVATE';
export type PlanPriceStatus = 'TO_DEFINE' | 'PROVISIONAL' | 'FINAL';
export type PlanPricingModel = 'FIXED' | 'TIERED_BY_COMPANIES';
export type PlanVersionStatus = 'DRAFT' | 'PUBLISHED' | 'SUPERSEDED';
export type PlanCycle = 'MONTHLY' | 'ANNUAL';
export type ContactRequestStatus = 'OPEN' | 'HANDLED';
export type PlanFeatureKind = 'LIMIT' | 'MODULE';

export interface PlanTierDTO {
  fromCompanies: number;
  /** Nulo = sem teto. */
  toCompanies: number | null;
  monthlyAmount: number | null;
}

/** Nulo = ilimitado. */
export interface PlanLimitsDTO {
  maxCompanies: number | null;
  maxUsers: number | null;
}

export interface PlanFeatureDTO {
  code: string;
  label: string;
  kind: PlanFeatureKind;
}

export interface PlanVersionDTO {
  id: string;
  planId: string;
  number: number;
  status: PlanVersionStatus;
  priceStatus: PlanPriceStatus;
  pricingModel: PlanPricingModel;
  monthlyAmount: number | null;
  tiers: PlanTierDTO[];
  annualEnabled: boolean;
  annualDiscountPercent: number | null;
  limits: PlanLimitsDTO;
  modules: string[];
  publishedAt: string | null;
  publishedBy: string | null;
  supersededAt: string | null;
}

/** Corpo do PUT da versão (só rascunho). */
export interface PlanVersionUpdateDTO {
  priceStatus: PlanPriceStatus;
  pricingModel: PlanPricingModel;
  monthlyAmount: number | null;
  tiers: PlanTierDTO[];
  annualEnabled: boolean;
  annualDiscountPercent: number | null;
  limits: PlanLimitsDTO;
  modules: string[];
}

export interface PlatformPlanSummaryDTO {
  id: string;
  code: string;
  name: string;
  visibility: PlanVisibility;
  active: boolean;
  privateFirmsCount: number;
  publishedVersion: { id: string; number: number; priceStatus: PlanPriceStatus; publishedAt: string | null } | null;
  draftVersion: { id: string; number: number } | null;
  subscriptionsCount: number;
}

export interface PlatformPlanDetailDTO {
  id: string;
  code: string;
  name: string;
  description: string | null;
  displayOrder: number;
  visibility: PlanVisibility;
  active: boolean;
  firmIds: string[];
  versions: PlanVersionDTO[];
}

/** Corpo do POST (com `code`) e do PUT (sem `code`; o código nunca muda). */
export interface PlatformPlanSaveDTO {
  code?: string;
  name: string;
  description: string | null;
  displayOrder: number | null;
  visibility: PlanVisibility;
  active?: boolean;
}

export interface PlanEventDTO {
  type: string;
  versionNumber: number | null;
  actor: string;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
}

export interface PlanQuoteDTO {
  companiesCounted: number;
  tier: { from: number; to: number | null } | null;
  monthlyAmount: number;
  annualAmount: number | null;
  /** Uma linha por passo do cálculo, pronta para exibir. */
  memory: string[];
}

export interface PlanCardDTO {
  id: string;
  code: string;
  name: string;
  description: string | null;
  versionNumber: number;
  priceStatus: PlanPriceStatus;
  pricingModel: PlanPricingModel;
  limits: PlanLimitsDTO;
  modules: { code: string; label: string }[];
  /** Nulo no modelo FIXED. */
  tiers: PlanTierDTO[] | null;
  annualEnabled: boolean;
  annualDiscountPercent: number | null;
  fitsUsage: boolean;
  /** Nulo com preço a definir ou acima do limite de empresas. */
  quote: PlanQuoteDTO | null;
  /** Só na pré-visualização da plataforma. */
  visibility?: PlanVisibility;
  versionStatus?: PlanVersionStatus;
  /** Plano que o escritório tem hoje (vínculo atual): o card ganha o selo "Seu plano". */
  current?: boolean;
  /** Versão publicada que o card mostra (a que um vínculo tomaria). */
  versionId?: string;
}

export interface PlanShowcaseDTO {
  usage: { companiesInUse: number; usersInUse: number };
  plans: PlanCardDTO[];
}

export interface TaxifyBillingDTO {
  firmStatus: FirmAccessStatus;
  readOnly: boolean;
  blockedReason: FirmBlockedReason | null;
  isAdmin: boolean;
  /** Sempre false na entrega 1: o botão final é o pedido de contratação. */
  checkoutEnabled: boolean;
  methods: string[];
  subscription: unknown | null;
  openContactRequest: { id: string; planId: string | null; cycle: PlanCycle | null; createdAt: string } | null;
  billingData: {
    documentNumberMasked: string | null;
    billingEmail: string | null;
    contactPhoneMasked: string | null;
    /** `documentNumber`, `billingEmail`, `contactPhone`. */
    missing: string[];
  } | null;
  canSubscribe: boolean;
  /** Vínculo atual do escritório (VP-RN-15); nulo sem plano ("Liberado pela CS Hub"). */
  currentPlan?: CurrentPlanDTO | null;
}

export interface CurrentPlanDTO {
  planName: string;
  versionNumber: number;
  priceStatus: PlanPriceStatus;
  cycle: PlanCycle;
  startsOn: string;
  tier: { from: number; to: number | null } | null;
  limits: PlanLimitsDTO;
  usage: { companiesInUse: number; usersInUse: number };
  overLimit: { companies: boolean; users: boolean };
  /** `monthlyAmount` nulo para quem não é ADMIN. */
  tierMismatch: { from: number; to: number | null; monthlyAmount: number | null } | null;
  modules: { code: string; label: string }[];
  /** Nulos para quem não é ADMIN (o valor é assunto do contrato do escritório com a CS Hub). */
  cycleAmount: number | null;
  monthlyAmount: number | null;
  monthlyEquivalent: number | null;
  memory: string[] | null;
  limitsEnforced: boolean;
}

export interface ContactRequestBody {
  planId?: string;
  cycle?: PlanCycle;
}

export interface ContactRequestResponse {
  id: string;
  createdAt: string;
  alreadyOpen: boolean;
}

export interface PlatformContactRequestDTO {
  id: string;
  firmId: string;
  firmName: string;
  planId: string | null;
  planVersionId: string | null;
  planVersionNumber: number | null;
  /** Valor do ciclo cotado na hora do pedido. */
  quotedAmount: number | null;
  planName: string | null;
  cycle: PlanCycle | null;
  firmStatus: FirmAccessStatus;
  requestedBy: string | null;
  createdAt: string;
  status: ContactRequestStatus;
  handledBy: string | null;
  handledAt: string | null;
  note: string | null;
}

export interface PlanListFilter {
  active?: boolean;
  visibility?: PlanVisibility;
}

export interface PlanPreviewQuery {
  firmId?: string;
  includeDrafts?: boolean;
  companies?: number | null;
}

/** Codes de erro da feature (a tela trata inline). */
export const PLAN_ERRORS = {
  codeExists: 'error.platform.plan.code.exists',
  invalid: 'error.platform.plan.invalid',
  firmInvalid: 'error.platform.plan.firm.invalid',
  inUse: 'error.platform.plan.in.use',
  draftExists: 'error.platform.plan.draft.exists',
  versionImmutable: 'error.platform.plan.version.immutable',
  versionInvalid: 'error.platform.plan.version.invalid',
  tiersInvalid: 'error.platform.plan.tiers.invalid',
  priceInvalid: 'error.platform.plan.price.invalid',
  moduleInvalid: 'error.platform.plan.module.invalid',
  limitInvalid: 'error.platform.plan.limit.invalid',
  discountInvalid: 'error.platform.plan.discount.invalid',
  notFound: 'error.platform.plan.not.found',
  versionNotFound: 'error.platform.plan.version.not.found',
  reasonRequired: 'error.platform.reason.required',
} as const;

export const BILLING_ERRORS = {
  adminOnly: 'error.billing.admin.only',
  firmSuspended: 'error.billing.firm.suspended',
  firmExempt: 'error.billing.firm.exempt',
  planNotFound: 'error.billing.plan.not.found',
  planUnavailable: 'error.billing.plan.unavailable',
  companiesInvalid: 'error.billing.companies.invalid',
} as const;

export const CONTACT_REQUEST_ERRORS = {
  notFound: 'error.platform.contact.request.not.found',
  noteInvalid: 'error.platform.contact.request.note.invalid',
} as const;

export const PLAN_VISIBILITY_LABELS: Record<PlanVisibility, string> = {
  PUBLIC: 'Pública',
  PRIVATE: 'Privada',
};

export const PLAN_PRICE_STATUS_LABELS: Record<PlanPriceStatus, string> = {
  TO_DEFINE: 'Preço a definir',
  PROVISIONAL: 'Preço provisório',
  FINAL: 'Preço final',
};

export const PLAN_PRICING_MODEL_LABELS: Record<PlanPricingModel, string> = {
  FIXED: 'Valor fixo mensal',
  TIERED_BY_COMPANIES: 'Faixas por número de empresas',
};

export const PLAN_VERSION_STATUS_LABELS: Record<PlanVersionStatus, string> = {
  DRAFT: 'Rascunho',
  PUBLISHED: 'Publicada',
  SUPERSEDED: 'Substituída',
};

export const PLAN_CYCLE_LABELS: Record<PlanCycle, string> = {
  MONTHLY: 'Mensal',
  ANNUAL: 'Anual',
};

export const CONTACT_REQUEST_STATUS_LABELS: Record<ContactRequestStatus, string> = {
  OPEN: 'Aberto',
  HANDLED: 'Tratado',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PIX: 'Pix',
  BOLETO: 'Boleto',
  CARD: 'Cartão',
};

export const BILLING_DATA_LABELS: Record<string, string> = {
  documentNumber: 'CNPJ',
  billingEmail: 'e-mail de cobrança',
  contactPhone: 'telefone',
};

export const PLAN_EVENT_LABELS: Record<string, string> = {
  PLAN_CREATED: 'Plano criado',
  PLAN_UPDATED: 'Plano alterado',
  VISIBILITY_CHANGED: 'Visibilidade alterada',
  PRIVATE_FIRMS_CHANGED: 'Escritórios privados alterados',
  VERSION_CREATED: 'Versão criada',
  VERSION_UPDATED: 'Versão alterada',
  VERSION_PUBLISHED: 'Versão publicada',
  VERSION_SUPERSEDED: 'Versão substituída',
  ACTIVATED: 'Plano ativado',
  DEACTIVATED: 'Plano desativado',
  PLAN_DELETED: 'Plano excluído',
  SUBSCRIBERS_MIGRATED: 'Assinantes migrados',
};

/** Textos de reserva por code, quando a API não manda `message`. */
export const PLAN_ERROR_FALLBACKS: Record<string, string> = {
  [PLAN_ERRORS.codeExists]: 'Já existe um plano com este código.',
  [PLAN_ERRORS.invalid]: 'Confira os dados do plano.',
  [PLAN_ERRORS.firmInvalid]: 'Um dos escritórios escolhidos não existe.',
  [PLAN_ERRORS.inUse]: 'O plano tem assinaturas e não pode ser excluído. Desative-o para tirar da venda.',
  [PLAN_ERRORS.draftExists]: 'O plano já tem um rascunho. Edite o rascunho existente.',
  [PLAN_ERRORS.versionImmutable]: 'Só o rascunho pode ser alterado ou publicado. Crie uma nova versão.',
  [PLAN_ERRORS.versionInvalid]: 'Informe o status do preço e o modelo de preço.',
  [PLAN_ERRORS.tiersInvalid]: 'As faixas precisam começar em 1, ser seguidas e terminar no limite de empresas.',
  [PLAN_ERRORS.priceInvalid]: 'Valor inválido: use mais que zero e até 2 casas decimais.',
  [PLAN_ERRORS.moduleInvalid]: 'Módulo inválido.',
  [PLAN_ERRORS.limitInvalid]: 'O limite precisa ser 1 ou mais (vazio = ilimitado).',
  [PLAN_ERRORS.discountInvalid]: 'O desconto anual vai de 0 a 100, com até 2 casas decimais.',
  [PLAN_ERRORS.notFound]: 'Plano não encontrado.',
  [PLAN_ERRORS.versionNotFound]: 'Versão não encontrada.',
  [PLAN_ERRORS.reasonRequired]: 'Informe o motivo da publicação.',
  [BILLING_ERRORS.adminOnly]: 'Só o administrador do escritório pode solicitar a contratação.',
  [BILLING_ERRORS.firmSuspended]: 'O acesso do escritório está suspenso. Fale com a CS Hub.',
  [BILLING_ERRORS.firmExempt]: 'Este escritório não precisa contratar.',
  [BILLING_ERRORS.planNotFound]: 'Este plano não está mais disponível. A lista foi atualizada.',
  [BILLING_ERRORS.planUnavailable]: 'Este plano não está disponível para o seu uso. A lista foi atualizada.',
  [BILLING_ERRORS.companiesInvalid]: 'Informe de 1 a 100.000 empresas.',
  [CONTACT_REQUEST_ERRORS.notFound]: 'Pedido não encontrado.',
  [CONTACT_REQUEST_ERRORS.noteInvalid]: 'A nota pode ter até 300 caracteres.',
};
