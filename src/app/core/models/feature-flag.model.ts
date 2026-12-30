import { Page } from './page.model';

/** Rollout de funcionalidades (spec 2026-11-29-rollout-funcionalidades-mvp). */

export const FEATURE_APPLICATION = 'taxify';

/** Chaves do catálogo do Taxify usadas pelo front. */
export const FEATURE_KEYS = {
  menuNfce: 'taxify.menu.nfce',
  menuCte: 'taxify.menu.cte',
  ibsCbsCalculator: 'taxify.reform.ibs-cbs-calculator',
  stockCredit: 'taxify.reform.stock-credit',
  monthClosingBoard: 'taxify.fiscal.month-closing-board',
  manualRectification: 'taxify.invoices.manual-rectification',
} as const;

/**
 * Padrão seguro do front (ROM-RN-10/12): sem o mapa do backend, vale o comportamento de antes do rollout. Os menus de
 * telas em produção ficam ligados; as telas da Reforma ficam desligadas.
 */
export const FEATURE_FALLBACK: Readonly<Record<string, boolean>> = {
  [FEATURE_KEYS.menuNfce]: true,
  [FEATURE_KEYS.menuCte]: true,
  [FEATURE_KEYS.ibsCbsCalculator]: false,
  [FEATURE_KEYS.stockCredit]: false,
  [FEATURE_KEYS.monthClosingBoard]: false,
  [FEATURE_KEYS.manualRectification]: false,
};

/** `GET /features/me`. */
export interface FeatureMapDTO {
  application: string;
  revision: number;
  evaluatedAt: string;
  features: Record<string, boolean>;
}

export type FeatureStage = 'DEVELOPMENT' | 'INTERNAL' | 'PILOT' | 'BETA' | 'GENERAL' | 'DEPRECATED';

/** Ordem da ROM-RN-02. */
export const FEATURE_STAGES: readonly FeatureStage[] = ['DEVELOPMENT', 'INTERNAL', 'PILOT', 'BETA', 'GENERAL', 'DEPRECATED'];

export type FeatureEffectiveSummary =
  | 'OFF_BY_MODULE'
  | 'OFF_BY_CEILING'
  | 'OFF_BY_KILL_SWITCH'
  | 'OFF_DEPRECATED'
  | 'PLATFORM_ONLY'
  | 'PILOT'
  | 'ALL';

export interface FeatureCeilingDTO {
  variable: string;
  enabled: boolean;
}

export interface PlatformFeatureDTO {
  key: string;
  application: string;
  name: string;
  description: string | null;
  specRef: string | null;
  /** Nulo só para texto do banco que o código não conhece. */
  stage: FeatureStage | null;
  killSwitch: boolean;
  requiresOwner: boolean;
  ceiling: FeatureCeilingDTO | null;
  failValue: boolean;
  inCode: boolean;
  firmCount: number;
  effectiveSummary: FeatureEffectiveSummary;
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface PlatformFeatureFirmDTO {
  firmId: string;
  name: string;
  status: string;
  addedAt: string | null;
  addedBy: string | null;
}

export interface PlatformFeatureDetailDTO extends PlatformFeatureDTO {
  firms: PlatformFeatureFirmDTO[];
  viewer: { platformOwner: boolean };
  moduleEnabled: boolean;
}

/** Página da lista: o envelope de sempre mais quem olha e se o módulo está ligado. */
export interface PlatformFeaturePageDTO extends Page<PlatformFeatureDTO> {
  viewer: { platformOwner: boolean };
  moduleEnabled: boolean;
}

export type FeatureEventType = 'SEEDED' | 'STAGE_CHANGED' | 'KILL_SWITCH_ON' | 'KILL_SWITCH_OFF' | 'FIRMS_CHANGED';

export interface FeatureEventDTO {
  id: string;
  type: FeatureEventType;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
  actorLogin: string;
  actorOwner: boolean;
  createdAt: string;
}

export interface FeatureListFilter {
  application?: string;
  stage?: FeatureStage | '';
  q?: string;
}

export const FEATURE_REASON_MIN = 10;
export const FEATURE_REASON_MAX = 500;
export const FEATURE_FIRMS_MAX = 500;

/** Codes de erro da feature. */
export const FEATURE_ERRORS = {
  applicationInvalid: 'error.feature.application.invalid',
  notFound: 'error.feature.flag.not.found',
  stageInvalid: 'error.feature.flag.stage.invalid',
  reasonRequired: 'error.feature.flag.reason.required',
  ownerRequired: 'error.feature.flag.owner.required',
  concurrentUpdate: 'error.feature.flag.concurrent.update',
  firmsInvalid: 'error.feature.flag.firms.invalid',
  firmsLimit: 'error.feature.flag.firms.limit',
  moduleDisabled: 'error.feature.module.disabled',
  disabled: 'error.feature.disabled',
} as const;

/** Textos de reserva (a `message` da API vence quando vier). */
export const FEATURE_ERROR_FALLBACKS: Record<string, string> = {
  [FEATURE_ERRORS.applicationInvalid]: 'Aplicação desconhecida.',
  [FEATURE_ERRORS.notFound]: 'Funcionalidade não encontrada.',
  [FEATURE_ERRORS.stageInvalid]: 'Estágio inválido.',
  [FEATURE_ERRORS.reasonRequired]: `Informe o motivo da mudança (de ${FEATURE_REASON_MIN} a ${FEATURE_REASON_MAX} caracteres).`,
  [FEATURE_ERRORS.ownerRequired]: 'Só o dono da plataforma pode fazer esta mudança.',
  [FEATURE_ERRORS.concurrentUpdate]: 'Outra pessoa alterou esta funcionalidade. Recarregamos os dados: confira e tente de novo.',
  [FEATURE_ERRORS.firmsInvalid]: 'Há escritórios inexistentes ou excluídos na lista.',
  [FEATURE_ERRORS.firmsLimit]: `A lista aceita no máximo ${FEATURE_FIRMS_MAX} escritórios.`,
  [FEATURE_ERRORS.moduleDisabled]: 'O controle de funcionalidades está desligado neste ambiente.',
  [FEATURE_ERRORS.disabled]: 'Recurso não disponível.',
};

/** Rotas de feature desligada que respondem 404 com estes codes: o front relê o mapa (ROM-RN-12). */
export const FEATURE_DISABLED_CODES: readonly string[] = [
  'error.reform.simulation.disabled',
  'error.reform.stock.disabled',
  FEATURE_ERRORS.disabled,
  // Fechamento do mês desligado para o escritório (contrato f1, seção 0).
  'error.feature.not.available',
];
