/**
 * Modo de captura do SIEG por escritório (spec 2026-11-27 captura SIEG por NSU, seção 6, F-NSU-02).
 * `GET/PUT /platform/firms/{firmId}/capture-providers`, só admin da plataforma.
 */

/** Modo gravado: por período ou por NSU (o paralelo é um NSU com data final). */
export type CaptureStoredMode = 'PERIOD' | 'NSU';

/** Modo em vigor hoje (`effectiveMode`): leva em conta a data do paralelo e o NSU ligado no ambiente. */
export type CaptureEffectiveMode = 'PERIOD' | 'PARALLEL' | 'NSU';

export interface CaptureProviderDTO {
  firmId: string;
  providerKey: string;
  mode: CaptureStoredMode;
  enabled: boolean;
  validFrom: string | null;
  parallelUntil: string | null;
  effectiveMode: CaptureEffectiveMode;
  /** NSU ligado no ambiente; desligado, todo escritório captura por período. */
  nsuEnabledInEnvironment: boolean;
  /** Duração padrão do paralelo, em dias (configuração do ambiente). */
  parallelDays: number;
  /** Aprovação da saída do paralelo (nulo = ainda não aprovada). */
  parallelExit: ParallelExitDTO | null;
  /** Em paralelo e passou da data-alvo sem aprovação. */
  overdue: boolean;
  /** O critério de saída está cumprido: libera o "Encerrar paralelo". */
  ready: boolean;
  streakDays: number;
  requiredDays: number;
  credential: CaptureCredentialDTO | null;
  preconditions: PreconditionDTO[];
  /** `UNVERIFIED` só na resposta do PUT que ligou o NSU com chave não confirmada pelo SIEG. */
  credentialWarning?: CredentialValidation | null;
}

export interface CaptureProviderRequestDTO {
  providerKey?: 'SIEG';
  mode: CaptureStoredMode;
  parallelUntil?: string | null;
  /** `false` com `mode: NSU` = NSU direto; não pode vir com `parallelUntil` (400 `invalidField: parallel`). */
  parallel?: boolean;
}

/** O que o admin escolhe na tela (o backend só conhece `mode` e `parallelUntil`). */
export type CaptureChoice = 'PERIOD' | 'PARALLEL' | 'NSU';

export const CAPTURE_ERRORS = {
  filterInvalid: 'error.capture.filter.invalid',
} as const;

/** Campo recusado no 400 (`invalidField`) para o texto de reserva. */
export const CAPTURE_FIELD_LABELS: Record<string, string> = {
  mode: 'o modo de captura',
  providerKey: 'o provedor',
  parallelUntil: 'a data final do paralelo',
  parallel: 'a combinação de NSU direto com data final',
};

// ------------------------------------------------------------------ Fase 2: saída do paralelo, credencial, pré-condições

export type ParallelExitKind = 'CRITERIA_MET' | 'OVERRIDE' | 'DIRECT';

/** Motivos da lista fechada do `OVERRIDE` (nunca texto livre: poderia levar dado de cliente). */
export type ParallelOverrideReason = 'EXPLAINED_READ_FAILURE' | 'EXPLAINED_NEW_COMPANY' | 'EXPLAINED_PROVIDER_COUNT' | 'OTHER';

export const OVERRIDE_REASONS: ParallelOverrideReason[] = [
  'EXPLAINED_READ_FAILURE',
  'EXPLAINED_NEW_COMPANY',
  'EXPLAINED_PROVIDER_COUNT',
  'OTHER',
];

export const OVERRIDE_REASON_LABELS: Record<ParallelOverrideReason, string> = {
  EXPLAINED_READ_FAILURE: 'Falha de leitura já explicada',
  EXPLAINED_NEW_COMPANY: 'Diferença de empresa nova já explicada',
  EXPLAINED_PROVIDER_COUNT: 'Diferença na contagem do SIEG já explicada',
  OTHER: 'Outro motivo (registrado fora do sistema)',
};

export interface ParallelExitDTO {
  approvedAt: string;
  approvedBy: string | null;
  kind: ParallelExitKind;
  reason: string | null;
}

export type CredentialValidation = 'VALID' | 'INVALID' | 'UNVERIFIED';

/** A chave do SIEG do escritório como a plataforma vê: nunca a chave nem a máscara. */
export interface CaptureCredentialDTO {
  configured: boolean;
  validation: CredentialValidation | null;
  validatedAt: string | null;
  providerDocuments: number | null;
}

export type PreconditionCode = 'CREDENTIAL_OK' | 'NOT_BLOCKED' | 'TERMS_ACCEPTED' | 'HAS_SIEG_COMPANIES' | 'ENCRYPTION_KEY_PRESENT';

export interface PreconditionDTO {
  code: PreconditionCode;
  ok: boolean;
}

export type ParallelCheckResult = 'PASSED' | 'FAILED' | 'SKIPPED';
export type ParallelCheckId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

export interface ParallelByType {
  NFE: number;
  NFCE: number;
  NFSE?: number | null;
}

export interface ParallelChecksDTO {
  onlyPeriod: number;
  onlyPeriodByType: ParallelByType;
  countShortfall: number;
  countShortfallByType: ParallelByType;
  countsMissing: number;
  cteCountDiff: number;
  periodEventsFound: number;
  streamHealthy: boolean;
  /** Fração de 0 a 1 com 4 casas; nulo = sem rodada de fluxo no dia. */
  upToDateRatio: number | null;
  pendingReadFailures: number;
}

export interface ParallelDayDTO {
  checkDate: string;
  result: ParallelCheckResult;
  checks: ParallelChecksDTO;
  failingChecks: ParallelCheckId[];
}

/** Critério de saída do paralelo: só contagens (`GET .../parallel-report` e `GET /capture-panel/nsu-parallel`). */
export interface ParallelReportDTO {
  firmId: string;
  effectiveMode: CaptureEffectiveMode;
  parallelUntil: string | null;
  overdue: boolean;
  ready: boolean;
  streakDays: number;
  requiredDays: number;
  crossesMonthTurn: boolean;
  /** Do dia mais novo para o mais antigo. */
  days: ParallelDayDTO[];
}

export interface ParallelExitRequestDTO {
  kind: 'CRITERIA_MET' | 'OVERRIDE';
  reason?: ParallelOverrideReason;
}

export const NSU_ERRORS = {
  notReady: 'error.capture.nsu.parallel.not.ready',
  notActive: 'error.capture.nsu.parallel.not.active',
  credentialMissing: 'error.capture.nsu.credential.missing',
  credentialInvalid: 'error.capture.nsu.credential.invalid',
  encryptionKeyMissing: 'error.capture.nsu.encryption.key.missing',
} as const;

/** Textos de reserva por code (a `message` da API vence quando vem). */
export const NSU_ERROR_FALLBACKS: Record<string, string> = {
  [NSU_ERRORS.notReady]: 'O paralelo ainda não cumpriu o critério de saída.',
  [NSU_ERRORS.notActive]: 'Este escritório não está em paralelo.',
  [NSU_ERRORS.credentialMissing]: 'O escritório não tem a chave do SIEG cadastrada.',
  [NSU_ERRORS.credentialInvalid]: 'A chave do SIEG do escritório foi recusada pelo SIEG.',
  [NSU_ERRORS.encryptionKeyMissing]: 'O servidor está sem a chave de cifra das credenciais. Fale com o suporte.',
};

export const PRECONDITION_LABELS: Record<PreconditionCode, string> = {
  CREDENTIAL_OK: 'Chave do SIEG cadastrada e aceita',
  NOT_BLOCKED: 'Escritório não bloqueado',
  TERMS_ACCEPTED: 'Termos aceitos pelo administrador do escritório',
  HAS_SIEG_COMPANIES: 'Pelo menos uma empresa ativa com a integração SIEG',
  ENCRYPTION_KEY_PRESENT: 'Chave de cifra das credenciais no servidor',
};
